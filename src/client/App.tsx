import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock3,
  FolderKanban,
  ListChecks,
  LogOut,
  Plus,
  ShieldCheck,
  Trash2,
  Users
} from "lucide-react";
import { api, Project, Role, Task, TaskPriority, TaskStatus, User } from "./api";

type AuthMode = "login" | "signup";

type DashboardData = {
  counts: {
    total: number;
    todo: number;
    inProgress: number;
    done: number;
    overdue: number;
  };
  recentTasks: Array<Task & { project: { id: string; name: string } }>;
  projects: Array<Project & { _count?: { tasks: number; members: number } }>;
};

const statusLabels: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  DONE: "Done"
};

const priorityLabels: Record<TaskPriority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High"
};

function createTempId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function buildDashboard(projects: Project[]): DashboardData {
  const tasks = projects.flatMap((project) =>
    project.tasks.map((task) => ({
      ...task,
      project: { id: project.id, name: project.name }
    }))
  );
  const sortedTasks = [...tasks].sort((left, right) => {
    const leftDate = left.dueDate ? new Date(left.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
    const rightDate = right.dueDate ? new Date(right.dueDate).getTime() : Number.MAX_SAFE_INTEGER;

    if (leftDate !== rightDate) {
      return leftDate - rightDate;
    }

    return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
  });

  return {
    counts: {
      total: tasks.length,
      todo: tasks.filter((task) => task.status === "TODO").length,
      inProgress: tasks.filter((task) => task.status === "IN_PROGRESS").length,
      done: tasks.filter((task) => task.status === "DONE").length,
      overdue: tasks.filter(isOverdue).length
    },
    recentTasks: sortedTasks.slice(0, 8),
    projects
  };
}

function formatDate(value?: string | null) {
  if (!value) {
    return "No date";
  }

  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(
    new Date(value)
  );
}

function isOverdue(task: Pick<Task, "dueDate" | "status">) {
  return Boolean(task.dueDate && task.status !== "DONE" && new Date(task.dueDate) < new Date());
}

function getProgress(project: Project) {
  if (!project.tasks.length) {
    return 0;
  }

  return Math.round((project.tasks.filter((task) => task.status === "DONE").length / project.tasks.length) * 100);
}

export function App() {
  const [token, setToken] = useState(() => localStorage.getItem("pf_token"));
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem("pf_user");
    return saved ? (JSON.parse(saved) as User) : null;
  });
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "", role: "MEMBER" as Role });
  const [projects, setProjects] = useState<Project[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isDeletingProject, setIsDeletingProject] = useState(false);
  const [projectForm, setProjectForm] = useState({ name: "", description: "", dueDate: "" });
  const [memberForm, setMemberForm] = useState({ userId: "", role: "MEMBER" as Role });
  const [taskForm, setTaskForm] = useState({
    title: "",
    description: "",
    assigneeId: "",
    dueDate: "",
    priority: "MEDIUM" as TaskPriority
  });

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedProjectId) ?? projects[0] ?? null,
    [projects, selectedProjectId]
  );
  const dashboard = useMemo(() => buildDashboard(projects), [projects]);

  const canManage = user?.role === "ADMIN";
  const selectedProjectIsPending = selectedProject?.id.startsWith("project-") ?? false;

  async function loadData(currentToken = token, currentUser = user) {
    if (!currentToken) {
      return;
    }

    const shouldLoadUsers = currentUser?.role === "ADMIN";
    const [projectPayload, userPayload] = await Promise.all([
      api<{ projects: Project[] }>("/api/projects", { token: currentToken }),
      shouldLoadUsers ? api<{ users: User[] }>("/api/users", { token: currentToken }) : Promise.resolve({ users: [] })
    ]);

    setProjects(projectPayload.projects);
    setUsers(shouldLoadUsers ? userPayload.users : []);
    setSelectedProjectId((current) =>
      current && projectPayload.projects.some((project) => project.id === current)
        ? current
        : projectPayload.projects[0]?.id ?? null
    );
  }

  useEffect(() => {
    if (token) {
      loadData().catch((error) => setMessage(error.message));
    }
  }, [token]);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsLoading(true);

    try {
      const payload =
        authMode === "signup"
          ? authForm
          : {
              email: authForm.email,
              password: authForm.password
            };
      const response = await api<{ user: User; token: string }>(`/api/auth/${authMode}`, {
        method: "POST",
        body: JSON.stringify(payload)
      });

      localStorage.setItem("pf_token", response.token);
      localStorage.setItem("pf_user", JSON.stringify(response.user));
      setToken(response.token);
      setUser(response.user);
      setAuthForm({ name: "", email: "", password: "", role: "MEMBER" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Authentication failed.");
    } finally {
      setIsLoading(false);
    }
  }

  function logout() {
    localStorage.removeItem("pf_token");
    localStorage.removeItem("pf_user");
    setToken(null);
    setUser(null);
    setProjects([]);
    setSelectedProjectId(null);
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !user) {
      return;
    }

    const tempProjectId = createTempId("project");
    const previousSelectedProjectId = selectedProjectId;
    const previousProjectForm = projectForm;
    const optimisticProject: Project = {
      id: tempProjectId,
      name: projectForm.name,
      description: projectForm.description || null,
      dueDate: projectForm.dueDate ? new Date(projectForm.dueDate).toISOString() : null,
      members: [{ id: createTempId("member"), role: "ADMIN", user }],
      tasks: []
    };

    setProjectForm({ name: "", description: "", dueDate: "" });
    setProjects((current) => [optimisticProject, ...current]);
    setSelectedProjectId(tempProjectId);

    try {
      const response = await api<{ project: Project }>("/api/projects", {
        token,
        method: "POST",
        body: JSON.stringify(projectForm)
      });
      setProjects((current) =>
        current.map((project) => (project.id === tempProjectId ? response.project : project))
      );
      setSelectedProjectId(response.project.id);
    } catch (error) {
      setProjects((current) => current.filter((project) => project.id !== tempProjectId));
      setSelectedProjectId(previousSelectedProjectId);
      setProjectForm(previousProjectForm);
      setMessage(error instanceof Error ? error.message : "Project could not be created.");
    }
  }

  async function deleteProject(project: Project) {
    if (!token) {
      return;
    }

    const confirmed = window.confirm(
      `Delete "${project.name}"? This will remove the project, its team members, and all tasks.`
    );

    if (!confirmed) {
      return;
    }

    setMessage("");
    setIsDeletingProject(true);
    const previousProjects = projects;
    const previousSelectedProjectId = selectedProjectId;
    const nextProjects = projects.filter((item) => item.id !== project.id);

    setProjects(nextProjects);
    setSelectedProjectId(nextProjects[0]?.id ?? null);

    try {
      await api(`/api/projects/${project.id}`, {
        token,
        method: "DELETE"
      });
      setMessage(`Deleted project "${project.name}".`);
    } catch (error) {
      setProjects(previousProjects);
      setSelectedProjectId(previousSelectedProjectId);
      setMessage(error instanceof Error ? error.message : "Project could not be deleted.");
    } finally {
      setIsDeletingProject(false);
    }
  }

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !selectedProject || !memberForm.userId) {
      return;
    }

    const selectedUser = users.find((availableUser) => availableUser.id === memberForm.userId);
    if (!selectedUser) {
      setMessage("Choose a valid user before adding a member.");
      return;
    }

    const previousProjects = projects;
    const previousMemberForm = memberForm;
    const optimisticMember: Project["members"][number] = {
      id: createTempId("member"),
      role: memberForm.role,
      user: selectedUser
    };

    setMemberForm({ userId: "", role: "MEMBER" });
    setProjects((current) =>
      current.map((project) =>
        project.id === selectedProject.id
          ? {
              ...project,
              members: [
                ...project.members.filter((member) => member.user.id !== optimisticMember.user.id),
                optimisticMember
              ]
            }
          : project
      )
    );

    try {
      const response = await api<{ member: Project["members"][number] }>(`/api/projects/${selectedProject.id}/members`, {
        token,
        method: "POST",
        body: JSON.stringify(memberForm)
      });
      setProjects((current) =>
        current.map((project) =>
          project.id === selectedProject.id
            ? {
                ...project,
                members: [
                  ...project.members.filter((member) => member.user.id !== response.member.user.id),
                  response.member
                ]
              }
            : project
        )
      );
    } catch (error) {
      setProjects(previousProjects);
      setMemberForm(previousMemberForm);
      setMessage(error instanceof Error ? error.message : "Member could not be added.");
    }
  }

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !selectedProject) {
      return;
    }

    const now = new Date().toISOString();
    const tempTaskId = createTempId("task");
    const previousTaskForm = taskForm;
    const assignee = selectedProject.members.find((member) => member.user.id === taskForm.assigneeId)?.user ?? null;
    const optimisticTask: Task = {
      id: tempTaskId,
      title: taskForm.title,
      description: taskForm.description || null,
      status: "TODO",
      priority: taskForm.priority,
      dueDate: taskForm.dueDate ? new Date(taskForm.dueDate).toISOString() : null,
      projectId: selectedProject.id,
      assigneeId: taskForm.assigneeId || null,
      assignee,
      createdAt: now,
      updatedAt: now
    };

    setTaskForm({ title: "", description: "", assigneeId: "", dueDate: "", priority: "MEDIUM" });
    setProjects((current) =>
      current.map((project) =>
        project.id === selectedProject.id ? { ...project, tasks: [optimisticTask, ...project.tasks] } : project
      )
    );

    try {
      const response = await api<{ task: Task }>(`/api/projects/${selectedProject.id}/tasks`, {
        token,
        method: "POST",
        body: JSON.stringify(taskForm)
      });
      setProjects((current) =>
        current.map((project) =>
          project.id === selectedProject.id
            ? {
                ...project,
                tasks: project.tasks.map((projectTask) =>
                  projectTask.id === tempTaskId ? response.task : projectTask
                )
              }
            : project
        )
      );
    } catch (error) {
      setProjects((current) =>
        current.map((project) =>
          project.id === selectedProject.id
            ? { ...project, tasks: project.tasks.filter((projectTask) => projectTask.id !== tempTaskId) }
            : project
        )
      );
      setTaskForm(previousTaskForm);
      setMessage(error instanceof Error ? error.message : "Task could not be created.");
    }
  }

  async function updateTaskStatus(task: Task, status: TaskStatus) {
    if (!token) {
      return;
    }

    if (task.status === status) {
      return;
    }

    if (task.id.startsWith("task-")) {
      return;
    }

    const previousProjects = projects;
    setProjects((current) =>
      current.map((project) => ({
        ...project,
        tasks: project.tasks.map((projectTask) =>
          projectTask.id === task.id ? { ...projectTask, status, updatedAt: new Date().toISOString() } : projectTask
        )
      }))
    );

    try {
      const response = await api<{ task: Task }>(`/api/tasks/${task.id}`, {
        token,
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      setProjects((current) =>
        current.map((project) => ({
          ...project,
          tasks: project.tasks.map((projectTask) => (projectTask.id === task.id ? response.task : projectTask))
        }))
      );
    } catch (error) {
      setProjects(previousProjects);
      setMessage(error instanceof Error ? error.message : "Task status could not be updated.");
    }
  }

  if (!token || !user) {
    return (
      <main className="auth-shell">
        <section className="auth-panel">
          <div>
            <span className="eyebrow">ProjectFlow</span>
            <h1>Run projects with clear roles, owners, and progress.</h1>
          </div>
          <form onSubmit={submitAuth} className="auth-form">
            <div className="segmented">
              <button type="button" className={authMode === "login" ? "active" : ""} onClick={() => setAuthMode("login")}>
                Login
              </button>
              <button type="button" className={authMode === "signup" ? "active" : ""} onClick={() => setAuthMode("signup")}>
                Signup
              </button>
            </div>
            {authMode === "signup" && (
              <>
                <label>
                  Name
                  <input
                    value={authForm.name}
                    onChange={(event) => setAuthForm({ ...authForm, name: event.target.value })}
                    required
                    minLength={2}
                  />
                </label>
                <label>
                  Role
                  <select
                    value={authForm.role}
                    onChange={(event) => setAuthForm({ ...authForm, role: event.target.value as Role })}
                  >
                    <option value="MEMBER">Member</option>
                    <option value="ADMIN">Admin</option>
                  </select>
                </label>
              </>
            )}
            <label>
              Email
              <input
                type="email"
                value={authForm.email}
                onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })}
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={authForm.password}
                onChange={(event) => setAuthForm({ ...authForm, password: event.target.value })}
                required
                minLength={6}
              />
            </label>
            <button className="primary-button" disabled={isLoading}>
              {isLoading ? "Working..." : authMode === "login" ? "Login" : "Create account"}
            </button>
            {message && <p className="notice">{message}</p>}
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <FolderKanban size={24} />
          <span>ProjectFlow</span>
        </div>
        <div className="profile">
          <strong>{user.name}</strong>
          <span>
            <ShieldCheck size={14} />
            {user.role === "ADMIN" ? "Admin" : "Member"}
          </span>
        </div>
        <nav className="project-nav" aria-label="Projects">
          {projects.map((project) => (
            <button
              key={project.id}
              className={selectedProject?.id === project.id ? "active" : ""}
              onClick={() => setSelectedProjectId(project.id)}
            >
              <span>{project.name}</span>
              <small>{getProgress(project)}%</small>
            </button>
          ))}
        </nav>
        <button className="ghost-button" onClick={logout}>
          <LogOut size={16} />
          Logout
        </button>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <span className="eyebrow">Dashboard</span>
            <h1>{selectedProject?.name ?? "No project selected"}</h1>
          </div>
          <button className="icon-button" onClick={() => loadData()} title="Refresh dashboard">
            <Clock3 size={18} />
          </button>
        </header>

        {message && (
          <button className="toast" onClick={() => setMessage("")}>
            {message}
          </button>
        )}

        <section className="metric-grid">
          <Metric icon={<ListChecks />} label="Total tasks" value={dashboard.counts.total} />
          <Metric icon={<Clock3 />} label="In progress" value={dashboard.counts.inProgress} />
          <Metric icon={<CheckCircle2 />} label="Completed" value={dashboard.counts.done} />
          <Metric icon={<Clock3 />} label="Overdue" value={dashboard.counts.overdue} warning />
        </section>

        <section className="content-grid">
          <div className="panel project-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Project progress</span>
                <h2>{selectedProject ? `${getProgress(selectedProject)}% complete` : "Create your first project"}</h2>
              </div>
              {selectedProject && (
                <div className="panel-actions">
                  <span className="pill">{selectedProject.tasks.length} tasks</span>
                  {canManage && (
                    <button
                      type="button"
                      className="danger-button"
                      onClick={() => deleteProject(selectedProject)}
                      disabled={isDeletingProject || selectedProjectIsPending}
                      title="Delete project"
                    >
                      <Trash2 size={16} />
                      Delete
                    </button>
                  )}
                </div>
              )}
            </div>
            {selectedProject ? (
              <>
                <div className="progress-track">
                  <div style={{ width: `${getProgress(selectedProject)}%` }} />
                </div>
                <div className="task-list">
                  {selectedProject.tasks.map((task) => (
                    <article key={task.id} className={`task-row ${isOverdue(task) ? "overdue" : ""}`}>
                      <div>
                        <strong>{task.title}</strong>
                        <span>{task.assignee?.name ?? "Unassigned"} - {formatDate(task.dueDate)}</span>
                      </div>
                      <select
                        value={task.status}
                        onChange={(event) => updateTaskStatus(task, event.target.value as TaskStatus)}
                        disabled={task.id.startsWith("task-")}
                      >
                        {Object.entries(statusLabels).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </article>
                  ))}
                  {!selectedProject.tasks.length && <p className="empty-state">No tasks yet.</p>}
                </div>
              </>
            ) : (
              <p className="empty-state">Admin users can create projects and invite teammates.</p>
            )}
          </div>

          <div className="panel side-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Team</span>
                <h2>{selectedProject?.members.length ?? 0} members</h2>
              </div>
              <Users size={20} />
            </div>
            <div className="member-list">
              {selectedProject?.members.map((member) => (
                <div key={member.id} className="member-row">
                  <div>
                    <strong>{member.user.name}</strong>
                    <span>{member.user.email}</span>
                  </div>
                  <span className="pill">{member.role}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {canManage && (
          <section className="forms-grid">
            <form className="panel compact-form" onSubmit={createProject}>
              <div className="panel-heading">
                <h2>New project</h2>
                <Plus size={18} />
              </div>
              <input
                placeholder="Project name"
                value={projectForm.name}
                onChange={(event) => setProjectForm({ ...projectForm, name: event.target.value })}
                required
              />
              <textarea
                placeholder="Description"
                value={projectForm.description}
                onChange={(event) => setProjectForm({ ...projectForm, description: event.target.value })}
              />
              <input
                type="date"
                value={projectForm.dueDate}
                onChange={(event) => setProjectForm({ ...projectForm, dueDate: event.target.value })}
              />
              <button className="primary-button">Create project</button>
            </form>

            <form className="panel compact-form" onSubmit={addMember}>
              <div className="panel-heading">
                <h2>Add member</h2>
                <Users size={18} />
              </div>
              <select
                value={memberForm.userId}
                onChange={(event) => setMemberForm({ ...memberForm, userId: event.target.value })}
                required
              >
                <option value="">Choose user</option>
                {users.map((availableUser) => (
                  <option key={availableUser.id} value={availableUser.id}>
                    {availableUser.name} ({availableUser.email})
                  </option>
                ))}
              </select>
              <select value={memberForm.role} onChange={(event) => setMemberForm({ ...memberForm, role: event.target.value as Role })}>
                <option value="MEMBER">Member</option>
                <option value="ADMIN">Admin</option>
              </select>
              <button className="primary-button" disabled={!selectedProject || selectedProjectIsPending}>
                Add to project
              </button>
            </form>

            <form className="panel compact-form" onSubmit={createTask}>
              <div className="panel-heading">
                <h2>New task</h2>
                <ListChecks size={18} />
              </div>
              <input
                placeholder="Task title"
                value={taskForm.title}
                onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })}
                required
              />
              <textarea
                placeholder="Description"
                value={taskForm.description}
                onChange={(event) => setTaskForm({ ...taskForm, description: event.target.value })}
              />
              <select
                value={taskForm.assigneeId}
                onChange={(event) => setTaskForm({ ...taskForm, assigneeId: event.target.value })}
              >
                <option value="">Unassigned</option>
                {selectedProject?.members.map((member) => (
                  <option key={member.user.id} value={member.user.id}>
                    {member.user.name}
                  </option>
                ))}
              </select>
              <div className="inline-fields">
                <select
                  value={taskForm.priority}
                  onChange={(event) => setTaskForm({ ...taskForm, priority: event.target.value as TaskPriority })}
                >
                  {Object.entries(priorityLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={taskForm.dueDate}
                  onChange={(event) => setTaskForm({ ...taskForm, dueDate: event.target.value })}
                />
              </div>
              <button className="primary-button" disabled={!selectedProject || selectedProjectIsPending}>
                Create task
              </button>
            </form>
          </section>
        )}
      </section>
    </main>
  );
}

function Metric({
  icon,
  label,
  value,
  warning
}: {
  icon: JSX.Element;
  label: string;
  value: number;
  warning?: boolean;
}) {
  return (
    <article className={`metric ${warning ? "warning" : ""}`}>
      <span>{icon}</span>
      <div>
        <strong>{value}</strong>
        <small>{label}</small>
      </div>
    </article>
  );
}

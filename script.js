const STORAGE_KEY = "momentum-board.tasks";
const LEGACY_STORAGE_KEY = "data";
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

const taskForm = document.getElementById("task-form");
const titleInput = document.getElementById("task-title");
const notesInput = document.getElementById("task-notes");
const priorityInput = document.getElementById("task-priority");
const dueDateInput = document.getElementById("task-due-date");
const submitButton = document.getElementById("submit-button");
const cancelEditButton = document.getElementById("cancel-edit-button");
const formMessage = document.getElementById("form-message");
const searchInput = document.getElementById("search-input");
const sortSelect = document.getElementById("sort-select");
const taskList = document.getElementById("task-list");
const filterButtons = Array.from(document.querySelectorAll("[data-filter]"));
const completeAllButton = document.getElementById("complete-all-button");
const clearCompletedButton = document.getElementById("clear-completed-button");
const resultsLabel = document.getElementById("results-label");
const nextDeadlineLabel = document.getElementById("next-deadline");
const totalCount = document.getElementById("total-count");
const activeCount = document.getElementById("active-count");
const completedCount = document.getElementById("completed-count");
const overdueCount = document.getElementById("overdue-count");
const completionRate = document.getElementById("completion-rate");

let tasks = loadTasks();
let currentFilter = "all";
let currentEditId = null;

taskForm.addEventListener("submit", handleSubmit);
cancelEditButton.addEventListener("click", resetForm);
searchInput.addEventListener("input", render);
sortSelect.addEventListener("change", render);
completeAllButton.addEventListener("click", markAllComplete);
clearCompletedButton.addEventListener("click", clearCompletedTasks);

filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
        currentFilter = button.dataset.filter;
        filterButtons.forEach((item) => item.classList.toggle("active", item === button));
        render();
    });
});

taskList.addEventListener("click", (event) => {
    const target = event.target;
    const actionButton = target.closest("[data-action]");

    if (!actionButton) {
        return;
    }

    const taskId = actionButton.closest("[data-task-id]")?.dataset.taskId;

    if (!taskId) {
        return;
    }

    if (actionButton.dataset.action === "toggle") {
        toggleTask(taskId);
        return;
    }

    if (actionButton.dataset.action === "edit") {
        startEditing(taskId);
        return;
    }

    if (actionButton.dataset.action === "delete") {
        deleteTask(taskId);
    }
});

render();

function handleSubmit(event) {
    event.preventDefault();
    formMessage.textContent = "";

    const title = titleInput.value.trim();
    const notes = notesInput.value.trim();
    const priority = priorityInput.value;
    const dueDate = dueDateInput.value;

    if (!title) {
        formMessage.textContent = "Add a title before saving.";
        titleInput.focus();
        return;
    }

    if (currentEditId) {
        tasks = tasks.map((task) =>
            task.id === currentEditId
                ? { ...task, title, notes, priority, dueDate }
                : task
        );
    } else {
        tasks.unshift({
            id: crypto.randomUUID(),
            title,
            notes,
            priority,
            dueDate,
            completed: false,
            createdAt: new Date().toISOString()
        });
    }

    persistTasks();
    resetForm();
    render();
}

function resetForm() {
    currentEditId = null;
    taskForm.reset();
    priorityInput.value = "medium";
    submitButton.textContent = "Add task";
    cancelEditButton.hidden = true;
    formMessage.textContent = "";
}

function startEditing(taskId) {
    const task = tasks.find((item) => item.id === taskId);

    if (!task) {
        return;
    }

    currentEditId = task.id;
    titleInput.value = task.title;
    notesInput.value = task.notes || "";
    priorityInput.value = task.priority;
    dueDateInput.value = task.dueDate || "";
    submitButton.textContent = "Save changes";
    cancelEditButton.hidden = false;
    formMessage.textContent = "Editing task details.";
    titleInput.focus();
}

function toggleTask(taskId) {
    tasks = tasks.map((task) =>
        task.id === taskId
            ? { ...task, completed: !task.completed }
            : task
    );
    persistTasks();
    render();
}

function deleteTask(taskId) {
    if (currentEditId === taskId) {
        resetForm();
    }

    tasks = tasks.filter((task) => task.id !== taskId);
    persistTasks();
    render();
}

function markAllComplete() {
    const hasActiveTasks = tasks.some((task) => !task.completed);

    if (!hasActiveTasks) {
        formMessage.textContent = "Everything is already complete.";
        return;
    }

    tasks = tasks.map((task) => ({ ...task, completed: true }));
    persistTasks();
    render();
    formMessage.textContent = "All tasks marked complete.";
}

function clearCompletedTasks() {
    const completedTasks = tasks.filter((task) => task.completed);

    if (!completedTasks.length) {
        formMessage.textContent = "There are no completed tasks to clear.";
        return;
    }

    tasks = tasks.filter((task) => !task.completed);
    persistTasks();
    render();
    formMessage.textContent = "Completed tasks removed.";
}

function render() {
    const visibleTasks = getVisibleTasks();
    taskList.innerHTML = "";

    if (!visibleTasks.length) {
        const emptyState = document.createElement("li");
        emptyState.className = "empty-state";
        emptyState.textContent =
            currentFilter === "all" && !searchInput.value.trim()
                ? "No tasks yet. Add your first task to start building momentum."
                : "No tasks match the current filter. Try another search or view.";
        taskList.appendChild(emptyState);
    } else {
        visibleTasks.forEach((task) => {
            taskList.appendChild(createTaskCard(task));
        });
    }

    updateSummary(visibleTasks);
}

function getVisibleTasks() {
    const searchTerm = searchInput.value.trim().toLowerCase();

    return [...tasks]
        .filter((task) => {
            if (currentFilter === "active") {
                return !task.completed;
            }

            if (currentFilter === "completed") {
                return task.completed;
            }

            if (currentFilter === "overdue") {
                return isOverdue(task);
            }

            return true;
        })
        .filter((task) => {
            if (!searchTerm) {
                return true;
            }

            const haystack = `${task.title} ${task.notes}`.toLowerCase();
            return haystack.includes(searchTerm);
        })
        .sort((left, right) => compareTasks(left, right, sortSelect.value));
}

function compareTasks(left, right, sortMode) {
    if (sortMode === "priority") {
        return PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority];
    }

    if (sortMode === "dueDate") {
        const leftValue = left.dueDate ? new Date(left.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const rightValue = right.dueDate ? new Date(right.dueDate).getTime() : Number.MAX_SAFE_INTEGER;

        if (leftValue !== rightValue) {
            return leftValue - rightValue;
        }
    }

    return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
}

function updateSummary(visibleTasks) {
    const total = tasks.length;
    const completed = tasks.filter((task) => task.completed).length;
    const active = total - completed;
    const overdue = tasks.filter(isOverdue).length;
    const completion = total ? Math.round((completed / total) * 100) : 0;
    const nextDeadline = getNextDeadline();

    totalCount.textContent = String(total);
    activeCount.textContent = String(active);
    completedCount.textContent = String(completed);
    overdueCount.textContent = String(overdue);
    completionRate.textContent = `${completion}%`;
    resultsLabel.textContent = `${visibleTasks.length} of ${total} task${total === 1 ? "" : "s"} shown`;
    nextDeadlineLabel.textContent = nextDeadline
        ? `Next deadline: ${formatDate(nextDeadline.dueDate)}`
        : "No upcoming deadlines";
}

function getNextDeadline() {
    return [...tasks]
        .filter((task) => !task.completed && task.dueDate)
        .sort((left, right) => new Date(left.dueDate) - new Date(right.dueDate))[0];
}

function createTaskCard(task) {
    const item = document.createElement("li");
    const overdue = isOverdue(task);
    item.className = `task-card${task.completed ? " completed" : ""}${overdue ? " overdue" : ""}`;
    item.dataset.taskId = task.id;

    const toggleButton = document.createElement("button");
    toggleButton.type = "button";
    toggleButton.className = "task-toggle";
    toggleButton.dataset.action = "toggle";
    toggleButton.setAttribute("aria-label", task.completed ? "Mark task incomplete" : "Mark task complete");
    toggleButton.textContent = task.completed ? "\u2713" : "\u25CB";

    const main = document.createElement("div");
    main.className = "task-main";

    const top = document.createElement("div");
    top.className = "task-top";

    const title = document.createElement("h3");
    title.className = "task-title";
    title.textContent = task.title;
    top.appendChild(title);

    main.appendChild(top);

    const meta = document.createElement("div");
    meta.className = "task-meta";
    meta.appendChild(createBadge(toTitleCase(task.priority), `priority-${task.priority}`));

    if (task.dueDate) {
        meta.appendChild(createBadge(`Due ${formatDate(task.dueDate)}`, overdue ? "overdue" : "due-date"));
    }

    if (task.notes) {
        const notes = document.createElement("p");
        notes.className = "task-notes";
        notes.textContent = task.notes;
        main.appendChild(notes);
    }

    main.appendChild(meta);

    const actions = document.createElement("div");
    actions.className = "task-actions";

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "task-action-button";
    editButton.dataset.action = "edit";
    editButton.textContent = "Edit";

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "task-action-button delete-button";
    deleteButton.dataset.action = "delete";
    deleteButton.textContent = "Delete";

    actions.append(editButton, deleteButton);
    main.appendChild(actions);

    item.append(toggleButton, main);
    return item;
}

function createBadge(label, className) {
    const badge = document.createElement("span");
    badge.className = `badge ${className}`;
    badge.textContent = label;
    return badge;
}

function isOverdue(task) {
    if (task.completed || !task.dueDate) {
        return false;
    }

    return task.dueDate < getToday();
}

function formatDate(value) {
    return new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric"
    }).format(new Date(`${value}T00:00:00`));
}

function getToday() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function toTitleCase(value) {
    return value.charAt(0).toUpperCase() + value.slice(1);
}

function persistTasks() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function loadTasks() {
    const storedTasks = localStorage.getItem(STORAGE_KEY);

    if (storedTasks) {
        try {
            const parsed = JSON.parse(storedTasks);
            if (Array.isArray(parsed)) {
                return parsed;
            }
        } catch (error) {
            console.error("Unable to read saved tasks.", error);
        }
    }

    const legacyMarkup = localStorage.getItem(LEGACY_STORAGE_KEY);

    if (!legacyMarkup) {
        return [];
    }

    const wrapper = document.createElement("div");
    wrapper.innerHTML = `<ul>${legacyMarkup}</ul>`;
    const legacyTasks = Array.from(wrapper.querySelectorAll("li")).map((item, index) => {
        const removeButton = item.querySelector("span");
        if (removeButton) {
            removeButton.remove();
        }

        return {
            id: `legacy-${index}-${Date.now()}`,
            title: item.textContent.trim(),
            notes: "",
            priority: "medium",
            dueDate: "",
            completed: item.classList.contains("checked"),
            createdAt: new Date().toISOString()
        };
    });

    localStorage.removeItem(LEGACY_STORAGE_KEY);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacyTasks));
    return legacyTasks;
}

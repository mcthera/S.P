let income = 0;
let items = [];
let authMode = 'login';

const form = document.getElementById('itemForm');
const tableBody = document.getElementById('tableBody');
const totalIncomeEl = document.getElementById('totalIncome');
const totalAllocatedEl = document.getElementById('totalAllocated');
const projectedSavingsEl = document.getElementById('projectedSavings');
const authCard = document.getElementById('authCard');
const authForm = document.getElementById('authForm');
const authEmail = document.getElementById('authEmail');
const authPassword = document.getElementById('authPassword');
const authSubmit = document.getElementById('authSubmit');
const authToggle = document.getElementById('authToggle');
const authMessage = document.getElementById('authMessage');
const accountCard = document.getElementById('accountCard');
const accountEmail = document.getElementById('accountEmail');
const incomeCard = document.getElementById('incomeCard');
const incomeForm = document.getElementById('incomeForm');
const incomeInput = document.getElementById('incomeInput');

async function request(url, options = {}) {
    const response = await fetch(url, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } });
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || 'The request could not be completed.');
    }
    return response.status === 204 ? null : response.json();
}

function renderApp() {
    tableBody.replaceChildren();
    let allocated = 0;

    items.forEach((item) => {
        allocated += Number(item.cost);
        const row = document.createElement('tr');
        const nameCell = document.createElement('td');
        const costCell = document.createElement('td');
        const priorityCell = document.createElement('td');
        const actionCell = document.createElement('td');
        const badge = document.createElement('span');
        const deleteButton = document.createElement('button');

        nameCell.textContent = item.name;
        costCell.textContent = `GHS ${Number(item.cost).toFixed(2)}`;
        badge.className = `badge priority-${item.priority}`;
        badge.textContent = item.priority == 1 ? 'Priority 1 (Must)' : item.priority == 2 ? 'Priority 2 (Important)' : 'Priority 3 (Want)';
        deleteButton.className = 'delete-btn';
        deleteButton.type = 'button';
        deleteButton.textContent = 'Remove';
        deleteButton.addEventListener('click', () => removeItem(item.id));

        priorityCell.appendChild(badge);
        actionCell.appendChild(deleteButton);
        row.append(nameCell, costCell, priorityCell, actionCell);
        tableBody.appendChild(row);
    });

    totalIncomeEl.textContent = `GHS ${income.toFixed(2)}`;
    totalAllocatedEl.textContent = `GHS ${allocated.toFixed(2)}`;
    const savings = income - allocated;
    projectedSavingsEl.textContent = `GHS ${savings.toFixed(2)}`;
    projectedSavingsEl.style.color = savings < 0 ? 'red' : 'var(--primary)';
}

function showAuthenticatedUser(user, savedItems) {
    income = Number(user.income);
    items = savedItems;
    authCard.classList.add('hidden');
    accountCard.classList.remove('hidden');
    incomeCard.classList.remove('hidden');
    accountEmail.textContent = user.email;
    incomeInput.value = income;
    renderApp();
}

authToggle.addEventListener('click', () => {
    authMode = authMode === 'login' ? 'register' : 'login';
    authSubmit.textContent = authMode === 'login' ? 'Log In' : 'Create Account';
    authToggle.textContent = authMode === 'login' ? 'Create Account' : 'Log In';
    authMessage.textContent = '';
});

authForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    authMessage.textContent = 'Connecting...';
    try {
        const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
        await request(endpoint, { method: 'POST', body: JSON.stringify({ email: authEmail.value, password: authPassword.value }) });
        const data = await request('/api/me');
        showAuthenticatedUser(data.user, data.items);
    } catch (error) {
        authMessage.textContent = error.message;
    }
});

incomeForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
        const data = await request('/api/me/income', { method: 'PUT', body: JSON.stringify({ income: incomeInput.value }) });
        income = Number(data.income);
        renderApp();
    } catch (error) {
        authMessage.textContent = error.message;
    }
});

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
        const item = await request('/api/items', {
            method: 'POST',
            body: JSON.stringify({
                name: document.getElementById('itemName').value,
                cost: document.getElementById('itemCost').value,
                priority: document.getElementById('itemPriority').value
            })
        });
        items.push(item);
        form.reset();
        renderApp();
    } catch (error) {
        authMessage.textContent = error.message;
    }
});

async function removeItem(id) {
    try {
        await request(`/api/items/${id}`, { method: 'DELETE' });
        items = items.filter((item) => item.id !== id);
        renderApp();
    } catch (error) {
        authMessage.textContent = error.message;
    }
}

document.getElementById('logoutButton').addEventListener('click', async () => {
    await request('/api/auth/logout', { method: 'POST' });
    window.location.reload();
});

async function loadSession() {
    try {
        const data = await request('/api/me');
        showAuthenticatedUser(data.user, data.items);
    } catch {
        renderApp();
    }
}

loadSession();
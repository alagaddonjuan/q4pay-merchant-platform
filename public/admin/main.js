document.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = '/admin/login.html';
        return;
    }

    const contentArea = document.getElementById('content-area');
    const navItems = document.querySelectorAll('.nav-item');

    // --- Logout ---
    document.getElementById('logout-button').addEventListener('click', () => {
        localStorage.removeItem('token');
        window.location.href = '/admin/login.html';
    });

    // --- Router and Page Loading Logic ---
    const routes = {
        '/merchants': { path: 'merchants.html', script: loadMerchantsData },
        '/payouts': { path: 'payouts.html', script: loadPayoutsData }
    };

    async function router() {
        const hash = window.location.hash.substring(1) || '/merchants';
        const route = routes[hash] || routes['/merchants'];
        navItems.forEach(item => item.classList.toggle('active', item.getAttribute('href') === `#${hash}`));
        try {
            const response = await fetch(route.path);
            contentArea.innerHTML = await response.text();
            if (route.script) {
                route.script();
            }
        } catch (error) {
            console.error("Error loading page content:", error);
        }
    }

    // --- Data Fetching Functions ---
    async function fetchAdminSummary() {
        try {
            const response = await fetch('/api/admin/summary', { headers: { 'Authorization': `Bearer ${token}` } });
            if (!response.ok) throw new Error('Failed to fetch summary');
            const summaryData = await response.json();
            const commissionEl = document.getElementById('total-commission');
            if (commissionEl) {
                commissionEl.textContent = parseFloat(summaryData.totalCommission).toFixed(2);
            }
        } catch (error) {
            console.error('Error fetching admin summary:', error);
        }
    }

    async function loadMerchantsData() {
        const merchantsTableBody = document.getElementById('merchants-table-body');
        try {
            const response = await fetch('/api/admin/merchants', { headers: { 'Authorization': `Bearer ${token}` } });
            if (!response.ok) throw new Error('Failed to fetch merchants');
            const merchants = await response.json();
            merchantsTableBody.innerHTML = '';
            merchants.forEach(merchant => {
                const row = document.createElement('tr');
                const actionButton = merchant.is_approved
                    ? `<button style="background-color: #28a745;" disabled>Approved</button>`
                    : `<button class="approve-btn" data-userid="${merchant.user_id}">Approve</button>`;
                row.innerHTML = `<td>${merchant.first_name} ${merchant.last_name}</td><td>${merchant.email}</td><td>${merchant.business_name || 'N/A'}</td><td>${merchant.is_verified ? 'Email Verified' : 'Pending'}</td><td>${actionButton}</td>`;
                merchantsTableBody.appendChild(row);
            });
        } catch (error) {
            console.error('Error fetching merchants:', error);
        }
    }

    async function loadPayoutsData() {
        const payoutsTableBody = document.getElementById('payouts-table-body');
        try {
            const response = await fetch('/api/admin/payouts', { headers: { 'Authorization': `Bearer ${token}` } });
            if (!response.ok) throw new Error('Failed to fetch payouts');
            const payouts = await response.json();
            payoutsTableBody.innerHTML = '';
            payouts.forEach(payout => {
                const row = document.createElement('tr');
                const reqDate = new Date(payout.requested_at).toLocaleString();
                row.innerHTML = `<td>${reqDate}</td><td>${payout.business_name || 'N/A'}</td><td>${parseFloat(payout.amount).toFixed(2)}</td><td><button class="paid-btn" data-requestid="${payout.id}">Mark as Paid</button></td>`;
                payoutsTableBody.appendChild(row);
            });
        } catch (error) {
            console.error('Error fetching payouts:', error);
        }
    }

    // --- Event Listener for Page Clicks ---
    contentArea.addEventListener('click', async (event) => {
        const button = event.target;
        
        // Handle Merchant Approval
        if (button.classList.contains('approve-btn')) {
            const userId = button.dataset.userid;
            button.textContent = 'Approving...';
            button.disabled = true;
            try {
                const response = await fetch('/api/admin/merchants/approve', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ userId })
                });
                if (!response.ok) throw new Error('Failed to approve');
                button.textContent = 'Approved';
                button.style.backgroundColor = '#28a745';
                button.classList.remove('approve-btn');
            } catch (error) {
                button.textContent = 'Error';
                button.style.backgroundColor = '#dc3545';
            }
        }

        // Handle Mark as Paid
        if (button.classList.contains('paid-btn')) {
            const requestId = button.dataset.requestid;
            button.textContent = 'Processing...';
            button.disabled = true;
            try {
                const response = await fetch('/api/admin/payouts/complete', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ requestId })
                });
                if (!response.ok) throw new Error('Failed to mark as paid');
                button.closest('tr').remove();
            } catch (error) {
                button.textContent = 'Error';
                button.style.backgroundColor = '#dc3545';
            }
        }
    });

    // --- Initial Load ---
    window.addEventListener('hashchange', router);
    fetchAdminSummary(); // Fetch summary on initial load
    router(); // Load initial route
});
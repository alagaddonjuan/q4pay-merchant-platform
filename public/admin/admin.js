document.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = '/admin/login.html';
        return;
    }

    const merchantsTableBody = document.getElementById('merchants-table-body');
    const payoutsTableBody = document.getElementById('payouts-table-body');

    // --- Fetch Merchants for Approval ---
    async function fetchMerchants() {
        try {
            const response = await fetch('/api/admin/merchants', { headers: { 'Authorization': `Bearer ${token}` } });
            if (!response.ok) throw new Error('Failed to fetch merchants');
            const merchants = await response.json();
            merchantsTableBody.innerHTML = '';
            merchants.forEach(merchant => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${merchant.first_name} ${merchant.last_name}</td>
                    <td>${merchant.email}</td>
                    <td>${merchant.business_name || 'N/A'}</td>
                    <td>${merchant.is_verified ? 'Email Verified' : 'Pending'}</td>
                    <td><button class="approve-btn" data-userid="${merchant.user_id}">Approve</button></td>
                `;
                merchantsTableBody.appendChild(row);
            });
        } catch (error) { console.error('Error fetching merchants:', error); }
    }

    // --- Fetch Pending Payouts ---
    async function fetchPayouts() {
        try {
            const response = await fetch('/api/admin/payouts', { headers: { 'Authorization': `Bearer ${token}` } });
            if (!response.ok) throw new Error('Failed to fetch payouts');
            const payouts = await response.json();
            payoutsTableBody.innerHTML = '';
            payouts.forEach(payout => {
                const row = document.createElement('tr');
                const reqDate = new Date(payout.requested_at).toLocaleString();
                row.innerHTML = `
                    <td>${reqDate}</td>
                    <td>${payout.business_name || 'N/A'}</td>
                    <td>${payout.email}</td>
                    <td>${parseFloat(payout.amount).toFixed(2)}</td>
                    <td><button class="paid-btn" data-requestid="${payout.id}">Mark as Paid</button></td>
                `;
                payoutsTableBody.appendChild(row);
            });
        } catch (error) { console.error('Error fetching payouts:', error); }
    }

    // --- Event Listeners for Buttons ---
    document.body.addEventListener('click', async (event) => {
        const token = localStorage.getItem('token'); // Ensure token is fresh
        
        // --- Handle Merchant Approval Clicks ---
        if (event.target.classList.contains('approve-btn')) {
            const button = event.target;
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

        // --- Handle Mark as Paid Clicks ---
        if (event.target.classList.contains('paid-btn')) {
            const button = event.target;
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
                
                // On success, remove the row from the pending list
                button.closest('tr').remove();

            } catch (error) {
                button.textContent = 'Error';
                button.style.backgroundColor = '#dc3545';
            }
        }
    });
    
    // --- Initial Data Load ---
    async function initialLoad() {
        try {
            const checkResponse = await fetch('/api/admin/merchants', { headers: { 'Authorization': `Bearer ${token}` } });
            if (!checkResponse.ok) {
                localStorage.removeItem('token');
                window.location.href = '/admin/login.html';
                return;
            }
            fetchMerchants();
            fetchPayouts();
        } catch (error) {
            localStorage.removeItem('token');
            window.location.href = '/admin/login.html';
        }
    }
    
    initialLoad();
});
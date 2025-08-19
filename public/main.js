document.addEventListener('DOMContentLoaded', () => {
    // --- Basic Setup & Protection ---
    const token = localStorage.getItem('token');
    if (!token) { window.location.href = '/login.html'; return; }
    
    const contentArea = document.getElementById('content-area');
    const navItems = document.querySelectorAll('.nav-item');
    const spinner = document.getElementById('spinner-overlay');
    const notification = document.getElementById('notification');

    // --- Global Fetch Options ---
    const getOptions = {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${token}` },
        cache: 'no-cache'
    };

    // --- UI Helper Functions ---
    function showSpinner() { spinner.style.display = 'flex'; }
    function hideSpinner() { spinner.style.display = 'none'; }

    function showNotification(message, type = 'success') {
        notification.textContent = message;
        notification.className = `notification ${type} show`;
        setTimeout(() => { notification.className = `notification ${type}`; }, 3000);
    }

    // --- Logout ---
    document.getElementById('logout-button').addEventListener('click', () => {
        localStorage.removeItem('token');
        window.location.href = '/login.html';
    });
    
    // --- Router Logic ---
    const routes = {
        '/overview': { path: 'overview.html', script: loadOverviewData },
        '/transactions': { path: 'transactions_content.html', script: loadTransactionsData },
        '/customers': { path: 'customers.html', script: loadCustomersData },
        '/profile': { path: 'profile.html', script: loadProfileData }
    };

    async function router() {
        showSpinner();
        const hash = window.location.hash.substring(1) || '/overview';
        let route, params;
        
        if (hash.startsWith('/customers/')) {
            params = hash.split('/')[2];
            route = { path: 'customer_details.html', script: () => loadCustomerDetailsData(params) };
        } else {
            route = routes[hash] || routes['/overview'];
        }

        if (route) {
            const baseHash = hash.startsWith('/customers/') ? '/customers' : (hash.split('?')[0] || '/overview');
            navItems.forEach(item => item.classList.toggle('active', item.getAttribute('href') === `#${baseHash}`));
            
            try {
                const response = await fetch(route.path, { cache: 'no-cache' });
                contentArea.innerHTML = await response.text();
                if (route.script) { await route.script(); }
            } catch (error) { console.error("Error loading page content:", error); }
        }
        hideSpinner();
    }

    // --- Data Fetching & Page Logic Functions ---
    async function loadOverviewData() {
        console.log("--- DEBUG: 1. Starting to load overview data... ---");
        try {
            console.log("--- DEBUG: 2. Fetching summary from /api/dashboard/summary ---");
            const response = await fetch('/api/dashboard/summary', getOptions);
            console.log("--- DEBUG: 3. Fetch response received. Status:", response.status);
            if (!response.ok) throw new Error(`Server responded with status: ${response.status}`);
            
            const data = await response.json();
            console.log("--- DEBUG: 4. Received data from server:", data);

            console.log("--- DEBUG: 5. Checking profile completion... ---");
            if (!data.isProfileComplete) {
                console.log("--- DEBUG: Profile incomplete. Redirecting... ---");
                window.location.href = '/business-profile.html';
                return;
            }

            console.log("--- DEBUG: 6. Checking approval status... ---");
            const approvalBanner = document.getElementById('approval-status-banner');
            if (approvalBanner && !data.isApproved) {
                approvalBanner.textContent = 'Your account is pending approval by an admin.';
                approvalBanner.style.display = 'block';
            }

            console.log("--- DEBUG: 7. Populating dashboard cards... ---");
            document.getElementById('transaction-count').textContent = data.transactionCount;
            document.getElementById('current-balance').textContent = parseFloat(data.currentBalance).toFixed(2);
            document.getElementById('total-payouts').textContent = parseFloat(data.totalPayouts).toFixed(2);
            
            const virtualAccountNumberEl = document.getElementById('virtual-account-number');
            const generateVAButton = document.getElementById('generate-va-button');
            if (data.virtualAccountNumber) {
                virtualAccountNumberEl.textContent = data.virtualAccountNumber;
                generateVAButton.style.display = 'none';
            } else {
                virtualAccountNumberEl.textContent = 'Not yet generated.';
                generateVAButton.style.display = 'block';
                generateVAButton.addEventListener('click', generateVirtualAccount);
            }
            
            const payoutButton = document.getElementById('payout-request-button');
            if (data.pendingPayout > 0) {
                payoutButton.textContent = `₦${parseFloat(data.pendingPayout).toFixed(2)} Pending`;
                payoutButton.disabled = true;
            } else if (data.currentBalance <= 0) {
                payoutButton.textContent = 'Insufficient Balance';
                payoutButton.disabled = true;
            } else {
                payoutButton.textContent = 'Request Payout';
                payoutButton.disabled = false;
                payoutButton.addEventListener('click', requestPayout);
            }
            console.log("--- DEBUG: 8. Finished populating data successfully. ---");

        } catch (error) {
            console.error("!!!!!! FATAL DASHBOARD ERROR - THIS IS THE PROBLEM !!!!!!!");
            console.error(error);
            // I have temporarily disabled the redirect so you can see this error.
            // localStorage.removeItem('token');
            // window.location.href = '/login.html';
        }
    }

    async function loadTransactionsData() {
        const tableBody = document.getElementById('transaction-table-body');
        const noTransactionsMessage = document.getElementById('no-transactions-message');
        try {
            const response = await fetch('/api/dashboard/transactions', getOptions);
            if (!response.ok) throw new Error('Could not fetch transactions.');
            const transactions = await response.json();
            tableBody.innerHTML = '';
            if (transactions.length === 0) {
                noTransactionsMessage.style.display = 'block';
            } else {
                noTransactionsMessage.style.display = 'none';
                transactions.forEach(tx => {
                    const row = document.createElement('tr');
                    const txDate = new Date(tx.transaction_date).toLocaleString();
                    row.innerHTML = `<td>${txDate}</td><td>${tx.transaction_reference}</td><td>${parseFloat(tx.amount).toFixed(2)}</td><td><span class="status-badge successful">${tx.status}</span></td>`;
                    tableBody.appendChild(row);
                });
            }
        } catch (error) { showNotification(error.message, 'error'); }
    }

    async function loadCustomersData() {
        const tableBody = document.getElementById('customers-table-body');
        const noCustomersMessage = document.getElementById('no-customers-message');
        try {
            const response = await fetch('/api/customers', getOptions);
            if (!response.ok) throw new Error('Could not fetch customers.');
            const customers = await response.json();
            tableBody.innerHTML = '';
            if (customers.length === 0) {
                noCustomersMessage.style.display = 'block';
            } else {
                noCustomersMessage.style.display = 'none';
                customers.forEach(customer => {
                    const row = document.createElement('tr');
                    row.dataset.id = customer.id;
                    row.style.cursor = 'pointer';
                    const lastActivity = new Date(customer.last_transaction_date).toLocaleDateString();
                    row.innerHTML = `<td>${customer.customer_name || 'N/A'}</td><td>${customer.customer_email}</td><td>${lastActivity}</td>`;
                    tableBody.appendChild(row);
                });
                tableBody.addEventListener('click', (event) => {
                    const clickedRow = event.target.closest('tr');
                    if (clickedRow && clickedRow.dataset.id) {
                        window.location.hash = `/customers/${clickedRow.dataset.id}`;
                    }
                });
            }
        } catch (error) { showNotification(error.message, 'error'); }
    }
    
    async function loadProfileData() {
        try {
            const response = await fetch('/api/profile', getOptions);
            if (!response.ok) throw new Error('Could not fetch profile.');
            const data = await response.json();
            document.getElementById('profile-firstName').textContent = data.first_name;
            document.getElementById('profile-lastName').textContent = data.last_name;
            document.getElementById('profile-email').textContent = data.email;
            document.getElementById('profile-phone').textContent = data.phone;
            document.getElementById('businessName').value = data.business_name || '';
            document.getElementById('businessAddress').value = data.business_address || '';
            document.getElementById('cacNumber').value = data.cac_number || '';
            const currentLogoImg = document.getElementById('current-logo');
            if (data.business_logo_url) {
                currentLogoImg.src = data.business_logo_url;
                currentLogoImg.style.display = 'block';
            } else {
                currentLogoImg.style.display = 'none';
            }
            const setupDiv = document.getElementById('2fa-setup');
            const enabledDiv = document.getElementById('2fa-enabled-message');
            if (data.is_two_factor_enabled) {
                setupDiv.style.display = 'none';
                enabledDiv.style.display = 'block';
            } else {
                setupDiv.style.display = 'block';
                enabledDiv.style.display = 'none';
                document.getElementById('enable-2fa-button').addEventListener('click', setup2FA);
            }
            document.getElementById('business-profile-form').addEventListener('submit', saveBusinessProfile);
            document.getElementById('verify-cac-button').addEventListener('click', verifyCAC);
        } catch (error) { console.error('Error loading profile data:', error); }
    }

    async function loadCustomerDetailsData(customerId) {
        try {
            const response = await fetch(`/api/customers/details/${customerId}`, getOptions);
            if (!response.ok) throw new Error('Could not load customer details.');
            const { customer, transactions } = await response.json();
            document.getElementById('customer-name-header').textContent = customer.customer_name;
            document.getElementById('customer-detail-name').textContent = customer.customer_name;
            document.getElementById('customer-detail-email').textContent = customer.customer_email;
            const tableBody = document.getElementById('customer-transactions-body');
            tableBody.innerHTML = '';
            if (transactions.length > 0) {
                transactions.forEach(tx => {
                    const row = document.createElement('tr');
                    const txDate = new Date(tx.transaction_date).toLocaleString();
                    row.innerHTML = `<td>${txDate}</td><td>${tx.transaction_reference}</td><td>${parseFloat(tx.amount).toFixed(2)}</td><td><span class="status-badge successful">${tx.status}</span></td>`;
                    tableBody.appendChild(row);
                });
            } else {
                tableBody.innerHTML = `<tr><td colspan="4" style="text-align: center;">No transactions found for this customer.</td></tr>`;
            }
        } catch (error) {
            console.error(error);
            contentArea.innerHTML = `<h2>Error</h2><p>${error.message}</p>`;
        }
    }
    
    // --- Action Functions (called by event listeners) ---
    async function requestPayout() {
        const payoutButton = document.getElementById('payout-request-button');
        payoutButton.textContent = 'Submitting...';
        payoutButton.disabled = true;
        try {
            const response = await fetch('/api/payouts/request', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.message);
            showNotification(data.message, 'success');
            loadOverviewData();
        } catch (error) {
            showNotification(error.message, 'error');
            payoutButton.textContent = 'Request Payout';
            payoutButton.disabled = false;
        }
    }

    async function generateVirtualAccount() {
        const generateVAButton = document.getElementById('generate-va-button');
        generateVAButton.textContent = 'Generating...';
        generateVAButton.disabled = true;
        try {
            const response = await fetch('/api/payments/create-virtual-account', { method: 'POST', headers: { 'Authorization': `Bearer ${token}` } });
            const data = await response.json();
            if (!response.ok) throw new Error(data.message || 'Could not generate account.');
            showNotification('Virtual account generated successfully!');
            loadOverviewData();
        } catch (error) {
            showNotification(error.message, 'error');
            generateVAButton.textContent = 'Generate Account';
            generateVAButton.disabled = false;
        }
    }

    async function setup2FA() {
        const setupDiv = document.getElementById('2fa-setup');
        const qrCodeDiv = document.getElementById('2fa-qr-code');
        const response = await fetch('/api/profile/2fa/setup', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const setupData = await response.json();
        document.getElementById('qr-code-image').src = setupData.qrCodeUrl;
        setupDiv.style.display = 'none';
        qrCodeDiv.style.display = 'block';
        document.getElementById('verify-2fa-button').addEventListener('click', verify2FA);
    }

    async function verify2FA() {
        const twoFactorToken = document.getElementById('2fa-token-input').value;
        const response = await fetch('/api/profile/2fa/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ token: twoFactorToken })
        });
        const result = await response.json();
        if (result.verified) {
            showNotification('2FA enabled successfully!');
            document.getElementById('2fa-qr-code').style.display = 'none';
            document.getElementById('2fa-enabled-message').style.display = 'block';
        } else {
            showNotification('Invalid token, please try again.', 'error');
        }
    }

    async function saveBusinessProfile(e) {
        e.preventDefault();
        const businessName = document.getElementById('businessName').value;
        const businessAddress = document.getElementById('businessAddress').value;
        const logoInput = document.getElementById('logo-input');
        try {
            const textResponse = await fetch('/api/profile/business', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ businessName, businessAddress })
            });
            if (!textResponse.ok) throw new Error('Failed to save details.');

            if (logoInput.files.length > 0) {
                const formData = new FormData();
                formData.append('logo', logoInput.files[0]);
                const fileResponse = await fetch('/api/profile/upload-logo', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}` },
                    body: formData,
                });
                if (!fileResponse.ok) throw new Error('Failed to upload logo.');
            }
            showNotification('Profile updated successfully!');
            loadProfileData();
        } catch (error) {
            showNotification(error.message, 'error');
        }
    }

    async function verifyCAC() {
        const cacNumber = document.getElementById('cacNumber').value;
        const cacStatusDiv = document.getElementById('cac-status');
        const verifyCacButton = document.getElementById('verify-cac-button');
        if (!cacNumber) {
            cacStatusDiv.textContent = 'Please enter a CAC number.';
            cacStatusDiv.className = 'cac-status error';
            return;
        }
        verifyCacButton.textContent = 'Verifying...';
        verifyCacButton.disabled = true;
        try {
            const response = await fetch('/api/profile/verify-cac', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ cacNumber })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message);
            cacStatusDiv.textContent = `Verified: ${result.data.company_name}`;
            cacStatusDiv.className = 'cac-status success';
        } catch (error) {
            cacStatusDiv.textContent = error.message;
            cacStatusDiv.className = 'cac-status error';
        } finally {
            verifyCacButton.textContent = 'Verify CAC';
            verifyCacButton.disabled = false;
        }
    }
    
    // Initial load trigger
    window.addEventListener('hashchange', router);
    router();
});
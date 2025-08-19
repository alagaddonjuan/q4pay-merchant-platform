document.addEventListener('DOMContentLoaded', () => {
    // Get references to all possible forms and elements
    const registerForm = document.getElementById('register-form');
    const loginForm = document.getElementById('login-form');
    const adminLoginForm = document.getElementById('admin-login-form');
    const errorDiv = document.getElementById('error-message');
    const notification = document.getElementById('notification');

    // --- UI Helper Function for Notifications ---
    function showNotification(message, type = 'success') {
        if (!notification) return; // Only run if the notification div exists
        notification.textContent = message;
        // Use a different class for info messages to style them differently
        const notificationType = type === 'info' ? 'info' : type;
        notification.className = `notification ${notificationType} show`;
        setTimeout(() => {
            notification.className = `notification ${notificationType}`;
        }, 4000); // Hide after 4 seconds
    }

    // --- REGISTRATION LOGIC ---
    if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if(errorDiv) errorDiv.style.display = 'none';

        const firstName = document.getElementById('firstName').value;
        const lastName = document.getElementById('lastName').value;
        const email = document.getElementById('email').value;
        const phone = document.getElementById('phone').value;
        const password = document.getElementById('password').value;
        const dob = document.getElementById('dob').value;
        const gender = document.getElementById('gender').value;
        const address = document.getElementById('address').value;
        const registerButton = registerForm.querySelector('button[type="submit"]');

        registerButton.textContent = 'Registering...';
        registerButton.disabled = true;

        try {
            const response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ firstName, lastName, email, password, phone, dob, gender, address }),
            });
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || 'Registration failed');
d            }
            
            showNotification('Registration successful! Please check your email.', 'success');
            setTimeout(() => window.location.href = '/login.html', 2000);

        } catch (error) {
            if(errorDiv) {
                errorDiv.textContent = error.message;
                errorDiv.style.display = 'block';
            }
        } finally {
            registerButton.textContent = 'Register';
            registerButton.disabled = false;
        }
    });
}

    // --- LOGIN LOGIC ---
    const formToUse = loginForm || adminLoginForm;
    if (formToUse) {
        formToUse.addEventListener('submit', async (e) => {
            e.preventDefault();
            if(errorDiv) errorDiv.style.display = 'none';

            const email = document.getElementById('email').value;
            const password = document.getElementById('password').value;
            const twoFaGroup = document.getElementById('2fa-group');
            const twoFaTokenInput = document.getElementById('2fa-token');
            const twoFactorToken = twoFaTokenInput ? twoFaTokenInput.value : null;

            try {
                const response = await fetch('/api/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password, token: twoFactorToken }),
                });
                
                const data = await response.json();
                if (!response.ok) throw new Error(data.message);

                if (data.twoFactorRequired) {
                    if (twoFaGroup) twoFaGroup.style.display = 'block';
                    // Use notification instead of alert
                    showNotification('Password correct. Please enter your 6-digit code.', 'info');
                } else if (data.token) {
                    localStorage.setItem('token', data.token);
                    const isAdmin = !!adminLoginForm;
                    window.location.href = isAdmin ? '/admin/layout.html' : '/dashboard.html';
                }

            } catch (error) {
                if(errorDiv) {
                    errorDiv.textContent = error.message;
                    errorDiv.style.display = 'block';
                }
            }
        });
    }
});
// Add this console.log to confirm the file is loading
console.log("business-profile.js script loaded");

document.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = '/login.html';
        return;
    }

    const businessProfileForm = document.getElementById('business-profile-form');
    const verifyCacButton = document.getElementById('verify-cac-button');
    const cacStatusDiv = document.getElementById('cac-status');
    const errorDiv = document.getElementById('error-message');

    // Add a check to make sure the form element was found
    if (!businessProfileForm) {
        console.error("Fatal Error: Could not find the form with ID 'business-profile-form'");
        return;
    }

    // --- Logic for CAC Verification Button (No changes here) ---
    if (verifyCacButton) {
        verifyCacButton.addEventListener('click', async () => {
            // ... (CAC logic remains the same)
        });
    }

    // --- Logic for Saving the Profile ---
    businessProfileForm.addEventListener('submit', async (e) => {
        e.preventDefault(); // Stop the form from reloading the page
        console.log("'Save and Continue' button clicked, form submission initiated.");
        
        if(errorDiv) errorDiv.style.display = 'none';

        const businessName = document.getElementById('businessName').value;
        const businessAddress = document.getElementById('businessAddress').value;

        try {
            const response = await fetch('/api/profile/business', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ businessName, businessAddress })
            });

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || 'Failed to update profile.');
            }

            console.log("Profile saved successfully, redirecting to dashboard...");
            window.location.href = '/dashboard.html';

        } catch (error) {
            console.error("Error submitting profile:", error);
            if(errorDiv) {
                errorDiv.textContent = error.message;
                errorDiv.style.display = 'block';
            }
        }
    });
});
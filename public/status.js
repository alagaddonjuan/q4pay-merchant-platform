document.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);

    const title = params.get('title');
    const message = params.get('message');
    const linkText = params.get('linkText');
    const linkHref = params.get('linkHref');

    if (title) {
        document.getElementById('status-title').textContent = title;
    }
    if (message) {
        document.getElementById('status-message').textContent = message;
    }
    if (linkText && linkHref) {
        const link = document.getElementById('status-link');
        link.textContent = linkText;
        link.href = linkHref;
    }
});
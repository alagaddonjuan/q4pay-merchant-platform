// This script runs on the payment-success.html page

document.addEventListener('DOMContentLoaded', () => {
    // Get the transaction details from the URL
    const params = new URLSearchParams(window.location.search);
    const transactionRef = params.get('ref');
    const amountPaid = params.get('amount');

    // Display the details on the page
    if (transactionRef) {
        document.getElementById('transaction-ref').textContent = transactionRef;
    }
    if (amountPaid) {
        document.getElementById('amount-paid').textContent = `NGN ${parseFloat(amountPaid).toFixed(2)}`;
    }
});
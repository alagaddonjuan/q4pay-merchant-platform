function payWithSquad() {
    const customerEmail = document.getElementById("email").value;
    const paymentAmount = document.getElementById("amount").value;
    
    if (!customerEmail || !paymentAmount) {
        alert("Please enter both email and amount.");
        return;
    }

    const squadInstance = new squad({
        onClose: () => console.log("Widget closed"),
        onLoad: () => console.log("Widget loaded successfully"),
        onSuccess: (response) => {
            verifyPaymentOnServer(response.transaction_ref, paymentAmount);
        },
        key: "pk_ad1cfe5a66704eecf9e4fe4154bde456aa4e01a4", // Replace with your Public Key
        email: customerEmail,
        amount: paymentAmount * 100, // Convert to kobo
        currency_code: "NGN",
    });

    squadInstance.setup();
    squadInstance.open();
}

async function verifyPaymentOnServer(transaction_ref, amount) {
    try {
        const response = await fetch('/api/payments/verify-payment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transaction_ref: transaction_ref })
        });

        if (!response.ok) {
            throw new Error('Verification request failed');
        }

        const result = await response.json();
        if (result.verified) {
            window.location.href = `/payment-success.html?ref=${transaction_ref}&amount=${amount}`;
        } else {
            window.location.href = '/payment-failed.html';
        }
    } catch (error) {
        console.error("Verification error:", error);
        window.location.href = '/payment-failed.html';
    }
}
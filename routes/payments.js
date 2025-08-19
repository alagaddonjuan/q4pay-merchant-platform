const express = require('express');
const router = express.Router();
const fetch = require('node-fetch');
const crypto = require('crypto');
const dbPool = require('../config/db');
const { protect } = require('../middleware/authMiddleware');

// Path: POST /api/payments/create-virtual-account
// This route is protected. Only a logged-in user can access it.
router.post('/create-virtual-account', protect, async (req, res) => {
    try {
        // Get the logged-in user's details from the database
        const [users] = await dbPool.query('SELECT * FROM merchants WHERE id = ?', [req.user.id]);
        if (users.length === 0) {
            return res.status(404).json({ message: 'User not found' });
        }
        const user = users[0];

        // Check if the user already has a virtual account
        if (user.virtual_account_number) {
            return res.status(400).json({ message: 'Virtual account already exists.' });
        }

        // --- Call Squad API ---
        const url = 'https://api.squadco.com/virtual-account';
        const TEST_BVN = "22222222222"; 

        const squadResponse = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${process.env.SQUAD_SECRET_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                "first_name": user.first_name,
                "last_name": user.last_name,
                "mobile_num": user.phone,
                "email": user.email,
                "customer_identifier": user.user_id,
                "bvn": TEST_BVN,
                "dob": "01/01/1990", // A placeholder DOB
                "gender": "1",
                "address": "123 Main Street", // A placeholder address
                "beneficiary_account": "0123456789" // Your GTBank account
            })
        });

        const data = await squadResponse.json();
        if (data.status !== 200) {
            throw new Error(data.message || "Failed to create virtual account");
        }

        const newAccountNumber = data.data.virtual_account_number;

        // --- Update User in Database ---
        await dbPool.query('UPDATE merchants SET virtual_account_number = ? WHERE id = ?', [newAccountNumber, user.id]);

        res.status(201).json({ 
            message: "Virtual account created successfully", 
            virtual_account_number: newAccountNumber 
        });

    } catch (error) {
        console.error("Error creating virtual account:", error);
        res.status(500).json({ message: error.message || "Server Error" });
    }
});

    // --- WEBHOOK LISTENER ---
// Path: POST /api/payments/squad-webhook
router.post('/squad-webhook', async (req, res) => {
    // 1. Verify the webhook signature
    const signature = req.headers['x-squad-signature'];
    const hash = crypto.createHmac('sha512', process.env.SQUAD_SECRET_KEY)
                       .update(JSON.stringify(req.body))
                       .digest('hex');

    if (signature !== hash) {
        console.error('Webhook verification failed.');
        return res.sendStatus(401); // Unauthorized
    }

    console.log('Webhook received and verified!');
    const transaction = req.body;

    try {
        // 2. Get the correct fee configuration from the database
        const paymentType = transaction.channel;
        const [feeConfigs] = await dbPool.query('SELECT * FROM fee_configs WHERE payment_type = ?', [paymentType]);
        
        if (feeConfigs.length === 0) {
            throw new Error(`No fee configuration found for payment type: ${paymentType}`);
        }
        const feeConfig = feeConfigs[0];

        // 3. Perform the fee and settlement calculations
        const grossAmount = parseFloat(transaction.principal_amount);
        const squadFee = parseFloat(transaction.fee_charged);
        const platformCommissionRate = parseFloat(feeConfig.percentage) / 100;

        // Calculate your commission without applying a cap
        const q4payCommission = grossAmount * platformCommissionRate;
        
        // Calculate the merchant's final settlement
        const merchantSettlement = grossAmount - squadFee - q4payCommission;

        // 4. Save or update the customer record
        const customerEmail = transaction.meta?.customer_email || `${transaction.sender_name.replace(/\s+/g, '.').toLowerCase()}@q4pay.customer`;
        const merchantCustomerId = `${transaction.customer_identifier}_${customerEmail}`;

        const [customerResult] = await dbPool.query(
            `INSERT INTO customers (merchant_user_id, customer_email, customer_name, merchant_customer_id) 
             VALUES (?, ?, ?, ?) 
             ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id), customer_name = VALUES(customer_name), last_transaction_date = CURRENT_TIMESTAMP`,
            [transaction.customer_identifier, customerEmail, transaction.sender_name, merchantCustomerId]
        );
        const customerId = customerResult.insertId;

        // 5. Save the complete transaction details to the database
        await dbPool.query(
            'INSERT INTO transactions (user_id, customer_id, transaction_reference, amount, status, channel, transaction_date, squad_fee, q4pay_commission, merchant_settlement, provider) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                transaction.customer_identifier,
                customerId,
                transaction.transaction_reference,
                grossAmount,
                'successful',
                transaction.channel,
                new Date(transaction.transaction_date),
                squadFee,
                q4payCommission,
                merchantSettlement,
                'squad'
            ]
        );
        console.log(`Transaction saved with correct uncapped commission for ${paymentType}`);
        
        // 6. Send a success response back to Squad
        res.sendStatus(200);

    } catch (error) {
        console.error('Error processing webhook:', error);
        res.sendStatus(500); // Let Squad know something went wrong
    }
});

    // Path: POST /api/payments/verify-payment
// Verifies a payment from the initial checkout form
router.post('/verify-payment', async (req, res) => {
    const { transaction_ref } = req.body;
    if (!transaction_ref) {
        return res.status(400).json({ message: 'Transaction reference is required' });
    }

    try {
        const url = `https://sandbox-api-d.squadco.com/transaction/verify/${transaction_ref}`;
        const response = await fetch(url, {
            method: 'GET',
            headers: { 'Authorization': `Bearer ${process.env.SQUAD_SECRET_KEY}` }
        });

        const data = await response.json();
        if (data.status === 200 && data.data.transaction_status === 'success') {
            res.status(200).json({ verified: true });
        } else {
            res.status(400).json({ verified: false });
        }
    } catch (error) {
        console.error("Verification error:", error);
        res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;
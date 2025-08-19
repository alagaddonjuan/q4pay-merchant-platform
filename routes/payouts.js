const express = require('express');
const router = express.Router();
const dbPool = require('../config/db');
const { protect } = require('../middleware/authMiddleware');
const sgMail = require('@sendgrid/mail');

sgMail.setApiKey(process.env.SENDGRID_API_KEY);

// Path: POST /api/payouts/request
// Creates a new payout request for the logged-in merchant
router.post('/request', protect, async (req, res) => {
    try {
        const [settlement] = await dbPool.query("SELECT SUM(merchant_settlement) as totalBalance FROM transactions WHERE user_id = ? AND status = 'successful'", [req.user.userID]);
        const totalBalance = settlement[0].totalBalance || 0;
        
        const [pending] = await dbPool.query("SELECT SUM(amount) as pendingPayout FROM payout_requests WHERE user_id = ? AND status = 'pending'", [req.user.userID]);
        const pendingPayout = pending[0].pendingPayout || 0;
        
        const availableBalance = totalBalance - pendingPayout;

        if (availableBalance <= 0) {
            return res.status(400).json({ message: 'Insufficient available balance for a payout.' });
        }

        await dbPool.query('INSERT INTO payout_requests (user_id, amount) VALUES (?, ?)', [req.user.userID, availableBalance]);
        
        const [users] = await dbPool.query('SELECT business_name FROM merchants WHERE user_id = ?', [req.user.userID]);
        const businessName = users[0].business_name || 'A merchant';

        const msg = {
    to: process.env.ADMIN_EMAIL,
    from: process.env.SENDER_EMAIL,
    subject: 'New Payout Request',
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: auto; border: 1px solid #ddd; padding: 20px;">
        <div style="text-align: center; margin-bottom: 20px;">
          <img src="https://pay.q4globalltd.com/logo.png" alt="Q4Pay Logo" style="width: 150px;">
        </div>
        <h2 style="text-align: center; color: #008080;">New Payout Request</h2>
        <p>A new payout request has been submitted and requires your attention.</p>
        <div style="background-color: #f8f9fa; padding: 15px; border-radius: 8px; margin: 20px 0;">
          <p><strong>Merchant:</strong> ${businessName}</p>
          <p><strong>Amount:</strong> ₦${parseFloat(availableBalance).toFixed(2)}</p>
        </div>
        <p>Please log in to the admin dashboard to review and process this request.</p>
      </div>
    `,
};
await sgMail.send(msg);

        res.status(201).json({ message: 'Payout request submitted successfully!' });

    } catch (error) {
        console.error("Error creating payout request:", error);
        res.status(500).json({ message: "Server Error" });
    }
});

module.exports = router;
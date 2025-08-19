const express = require('express');
const router = express.Router();
const dbPool = require('../config/db');
const { protect } = require('../middleware/authMiddleware');
const { admin } = require('../middleware/adminMiddleware');

// Path: GET /api/admin/merchants
// Fetches all merchants for the admin to review
router.get('/merchants', protect, admin, async (req, res) => {
    try {
        const [merchants] = await dbPool.query(
            // Add is_approved to the query
            'SELECT user_id, first_name, last_name, email, business_name, is_verified, is_approved FROM merchants WHERE is_admin = FALSE ORDER BY created_at DESC'
        );
        res.json(merchants);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});


// We will add the 'approve' route later
// Add this new route inside routes/admin.js

// Path: POST /api/admin/merchants/approve
// Approves a merchant
router.post('/merchants/approve', protect, admin, async (req, res) => {
    const { userId } = req.body;
    if (!userId) {
        return res.status(400).json({ message: 'User ID is required' });
    }

    try {
        await dbPool.query(
            'UPDATE merchants SET is_approved = TRUE WHERE user_id = ?',
            [userId]
        );
        res.status(200).json({ message: 'Merchant approved successfully' });
    } catch (error) {
        console.error("Error approving merchant:", error);
        res.status(500).json({ message: 'Server Error' });
    }
});

    // Path: GET /api/admin/payouts
// Fetches all pending payout requests
router.get('/payouts', protect, admin, async (req, res) => {
    try {
        const [requests] = await dbPool.query(
            `SELECT pr.id, pr.amount, pr.status, pr.requested_at, m.email, m.business_name 
             FROM payout_requests pr 
             JOIN merchants m ON pr.user_id = m.user_id 
             WHERE pr.status = 'pending' 
             ORDER BY pr.requested_at ASC`
        );
        res.json(requests);
    } catch (error) {
        console.error("Error fetching payout requests:", error);
        res.status(500).json({ message: 'Server Error' });
    }
});

    // Fetches summary data for the admin dashboard
router.get('/summary', protect, admin, async (req, res) => {
    try {
        const [commissionResult] = await dbPool.query(
            "SELECT SUM(q4pay_commission) as totalCommission FROM transactions WHERE status = 'successful'"
        );
        const totalCommission = commissionResult[0].totalCommission || 0;
        res.json({ totalCommission });
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

    // Path: POST /api/admin/payouts/complete
// Marks a payout request as paid
router.post('/payouts/complete', protect, admin, async (req, res) => {
    const { requestId } = req.body;
    if (!requestId) {
        return res.status(400).json({ message: 'Request ID is required' });
    }

    try {
        // This is a simplification. A real system would also need to deduct
        // the amount from the merchant's transaction records to prevent double payouts.
        await dbPool.query(
            "UPDATE payout_requests SET status = 'paid' WHERE id = ?",
            [requestId]
        );
        res.status(200).json({ message: 'Payout marked as paid' });
    } catch (error) {
        console.error("Error completing payout:", error);
        res.status(500).json({ message: 'Server Error' });
    }
});

module.exports = router;
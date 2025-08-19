const express = require('express');
const router = express.Router();
const dbPool = require('../config/db');
const { protect } = require('../middleware/authMiddleware');
const multer = require('multer');
const { storage } = require('../config/cloudinary');
const upload = multer({ storage });

// Path: GET /api/profile
// Fetches the logged-in user's profile information
router.get('/', protect, async (req, res) => {
    try {
        // The user's ID is available from the 'protect' middleware
        const [users] = await dbPool.query(
            'SELECT first_name, last_name, email, phone, business_name, business_address, business_logo_url, cac_number, is_two_factor_enabled FROM merchants WHERE id = ?',
            [req.user.id]
        );

        if (users.length === 0) {
            return res.status(404).json({ message: 'User not found' });
        }

        res.json(users[0]);

    } catch (error) {
        console.error("Error fetching profile data:", error);
        res.status(500).json({ message: "Server error" });
    }
});

// Path: POST /api/profile/business
// Saves the logged-in user's business details
router.post('/business', protect, async (req, res) => {
    const { businessName, businessAddress } = req.body;
    // Note: We'll handle the logo URL separately later

    if (!businessName || !businessAddress) {
        return res.status(400).json({ message: "Business name and address are required." });
    }

    try {
        await dbPool.query(
            'UPDATE merchants SET business_name = ?, business_address = ? WHERE id = ?',
            [businessName, businessAddress, req.user.id]
        );

        res.status(200).json({ message: 'Business profile updated successfully!' });

    } catch (error) {
        console.error("Error updating business profile:", error);
        res.status(500).json({ message: "Server error" });
    }
});

// Path: POST /api/profile/verify-cac
// Verifies a merchant's CAC number via Squad
router.post('/verify-cac', protect, async (req, res) => {
    const { cacNumber } = req.body;
    if (!cacNumber) {
        return res.status(400).json({ message: 'CAC Number is required' });
    }

    try {
        // --- Call Squad API for CAC Resolution ---
        const url = `https://api.squadco.com/payout/company/lookup/cac?rc_number=${cacNumber}`;
        
        const squadResponse = await fetch(url, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${process.env.SQUAD_SECRET_KEY}`
            }
        });

        const data = await squadResponse.json();

        // Check if Squad's response indicates success
        if (data.status === 200 && data.success === true) {
            // --- Update User in Database ---
            await dbPool.query(
                'UPDATE merchants SET cac_number = ?, is_cac_verified = TRUE WHERE id = ?',
                [cacNumber, req.user.id]
            );

            // Send back the verified company data
            res.status(200).json({
                message: 'CAC verification successful!',
                data: data.data
            });
        } else {
            // If Squad returns an error (e.g., number not found)
            await dbPool.query(
                'UPDATE merchants SET is_cac_verified = FALSE WHERE id = ?',
                [req.user.id]
            );
            throw new Error(data.message || 'Invalid CAC Number or API error.');
        }

    } catch (error) {
        console.error("CAC verification error:", error);
        res.status(500).json({ message: error.message || "Server Error" });
    }
});

    // Path: POST /api/profile/2fa/setup
// Generates a new 2FA secret and QR code for the user
router.post('/2fa/setup', protect, async (req, res) => {
    try {
        const speakeasy = require('speakeasy');
        const qrcode = require('qrcode');

        const secret = speakeasy.generateSecret({
            name: `Q4Pay (${req.user.email})`, // Shows up in the user's auth app
        });

        // Save the temporary secret to the database
        await dbPool.query(
            'UPDATE merchants SET two_factor_secret = ? WHERE id = ?',
            [secret.base32, req.user.id]
        );

        // Generate a QR code for the user to scan
        qrcode.toDataURL(secret.otpauth_url, (err, data_url) => {
            if (err) {
                return res.status(500).json({ message: 'Error generating QR code' });
            }
            res.json({
                secret: secret.base32,
                qrCodeUrl: data_url,
            });
        });
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

// Path: POST /api/profile/2fa/verify
// Verifies the user's code and enables 2FA
router.post('/2fa/verify', protect, async (req, res) => {
    const { token } = req.body;
    try {
        const speakeasy = require('speakeasy');

        const [users] = await dbPool.query('SELECT two_factor_secret FROM merchants WHERE id = ?', [req.user.id]);
        const user = users[0];

        const verified = speakeasy.totp.verify({
            secret: user.two_factor_secret,
            encoding: 'base32',
            token: token,
        });

        if (verified) {
            await dbPool.query('UPDATE merchants SET is_two_factor_enabled = TRUE WHERE id = ?', [req.user.id]);
            res.json({ verified: true });
        } else {
            res.json({ verified: false });
        }
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

    // Path: POST /api/profile/upload-logo
    // Handles merchant logo upload
router.post('/upload-logo', protect, upload.single('logo'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'No file uploaded.' });
        }
        
        const logoUrl = req.file.path; // Get the secure URL from Cloudinary

        // Save the URL to the user's profile in the database
        await dbPool.query(
            'UPDATE merchants SET business_logo_url = ? WHERE id = ?',
            [logoUrl, req.user.id]
        );

        res.json({
            message: 'Logo uploaded successfully!',
            logoUrl: logoUrl,
        });

    } catch (error) {
        console.error('Logo upload error:', error);
        res.status(500).json({ message: 'Error uploading logo.' });
    }
});

module.exports = router;
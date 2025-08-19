const express = require('express');
const bcrypt = require('bcryptjs');
const jwt =require('jsonwebtoken');
const crypto = require('crypto');
const dbPool = require('../config/db');
require('dotenv').config();
const sgMail = require('@sendgrid/mail'); // Import SendGrid

// Set SendGrid API Key
sgMail.setApiKey(process.env.SENDGRID_API_KEY);

const router = express.Router();

// --- REGISTRATION ROUTE ---
router.post('/register', async (req, res) => {
    // 1. Collect all data from the form
    const { firstName, lastName, email, password, phone, dob, gender, address } = req.body;
    if (!email || !password || !firstName || !lastName || !phone || !dob || !gender || !address) {
        return res.status(400).json({ message: "All fields are required" });
    }

    try {
        // 2. Save new merchant to your local DB with all details
        const [existingUsers] = await dbPool.query('SELECT email FROM merchants WHERE email = ?', [email]);
        if (existingUsers.length > 0) {
            return res.status(409).json({ message: "User with this email already exists" });
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        const userID = `USER-${crypto.randomBytes(6).toString('hex')}`;
        const verificationToken = crypto.randomBytes(32).toString('hex');

        await dbPool.query(
            'INSERT INTO merchants (user_id, email, password, first_name, last_name, phone, verification_token, dob, gender, address) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [userID, email, hashedPassword, firstName, lastName, phone, verificationToken, dob, gender, address]
        );
        console.log("Merchant with full details saved to local database.");

        // 3. Automatically register on TechVibes with complete data
        try {
            const techvibesApiUrl = 'https://techvibs.com/bank/api_general/register_submit_api.php';
            const techvibesResponse = await fetch(techvibesApiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    "last_name": lastName,
                    "other_names": firstName,
                    "phone": phone,
                    "email": email,
                    "dob": dob.split('-').reverse().join('/'), // Convert YYYY-MM-DD to DD/MM/YYYY
                    "address": address,
                    "gender": gender,
                    "username": email,
                    "password": password,
                    "pin": "1234",
                    "bvn": "22222222222",
                    "fintech-token": process.env.TECHVIBES_FINTECH_TOKEN
                })
            });
            const techvibesData = await techvibesResponse.json();
            if (techvibesData.status !== 'success') {
                console.error("TechVibes registration failed:", techvibesData.message);
            } else {
                console.log("Merchant also registered on TechVibes successfully.");
                const newAccountNumber = techvibesData.data.accountNumber;
                await dbPool.query('UPDATE merchants SET techvibes_account_number = ? WHERE email = ?', [newAccountNumber, email]);
            }
        } catch (techvibesError) {
            console.error("Error calling TechVibes API:", techvibesError);
        }

        // --- Step 4: Send the Q4Pay verification email ---
        const verificationUrl = `https://pay.q4globalltd.com/api/auth/verify-email?token=${verificationToken}`;
        
        const msg = {
            to: email,
            from: process.env.SENDER_EMAIL,
            subject: 'Verify Your Q4Pay Account',
            html: `
              <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: auto; border: 1px solid #ddd; padding: 20px;">
                <div style="text-align: center; margin-bottom: 20px;">
                  <img src="https://pay.q4globalltd.com/logo.png" alt="Q4Pay Logo" style="width: 150px;">
                </div>
                <h2 style="text-align: center; color: #008080;">Welcome to Q4Pay!</h2>
                <p>Thank you for registering. Please click the button below to verify your email address.</p>
                <div style="text-align: center; margin: 30px 0;">
                  <a href="${verificationUrl}" target="_blank" style="background-color: #008080; color: #ffffff; padding: 15px 25px; text-decoration: none; border-radius: 8px; font-size: 16px;">Verify My Email</a>
                </div>
                <p>If the button above does not work, copy and paste this link into your browser:</p>
                <p style="word-break: break-all; text-align: center; font-size: 12px;"><a href="${verificationUrl}" target="_blank">${verificationUrl}</a></p>
              </div>
            `,
        };
        await sgMail.send(msg);

        res.status(201).json({ message: "Registration successful. Please check your email." });

    } catch (error) {
        console.error("Registration error:", error);
        res.status(500).json({ message: "An error occurred during registration" });
    }
});

        
        

// --- NEW: EMAIL VERIFICATION ROUTE ---
router.get('/verify-email', async (req, res) => {
    const { token } = req.query;
    if (!token) {
        // Redirect to the status page with an error message
        return res.redirect(`/status.html?title=Error&message=Verification token is missing.`);
    }
    try {
        const [users] = await dbPool.query('SELECT * FROM merchants WHERE verification_token = ?', [token]);
        if (users.length === 0) {
            return res.redirect(`/status.html?title=Error&message=Invalid or expired verification token.`);
        }
        
        await dbPool.query('UPDATE merchants SET is_verified = TRUE, verification_token = NULL WHERE verification_token = ?', [token]);

        // Redirect to the status page with a success message
        const title = "Success!";
        const message = "Your email has been verified. You can now log in to your account.";
        res.redirect(`/status.html?title=${encodeURIComponent(title)}&message=${encodeURIComponent(message)}`);

    } catch (error) {
        console.error("Verification error:", error);
        const title = "Server Error";
        const message = "An error occurred during verification. Please try again later.";
        res.redirect(`/status.html?title=${encodeURIComponent(title)}&message=${encodeURIComponent(message)}`);
    }
});


// --- LOGIN ROUTE (with verification check) ---
router.post('/login', async (req, res) => {
    const { email, password, token: twoFactorToken } = req.body;
    if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required" });
    }
    try {
        const [users] = await dbPool.query('SELECT * FROM merchants WHERE email = ?', [email]);
        if (users.length === 0) return res.status(401).json({ message: "Invalid credentials" });
        const user = users[0];
        if (!user.is_verified) return res.status(403).json({ message: "Please verify your email address" });

        const isPasswordCorrect = await bcrypt.compare(password, user.password);
        if (!isPasswordCorrect) return res.status(401).json({ message: "Invalid credentials" });

        // --- 2FA LOGIC ---
        if (user.is_two_factor_enabled) {
            if (!twoFactorToken) {
                // Password is correct, but 2FA is needed.
                return res.status(200).json({ twoFactorRequired: true });
            }
            const speakeasy = require('speakeasy');
            const verified = speakeasy.totp.verify({
                secret: user.two_factor_secret,
                encoding: 'base32',
                token: twoFactorToken,
            });

            if (!verified) {
                return res.status(401).json({ message: "Invalid 2FA token" });
            }
        }

        const token = jwt.sign(
            { id: user.id, userID: user.user_id, email: user.email },
            process.env.JWT_SECRET,
            { expiresIn: '1h' }
        );
        res.status(200).json({ message: "Login successful", token: token });

    } catch (error) {
        res.status(500).json({ message: "An error occurred during login" });
    }
});

module.exports = router;
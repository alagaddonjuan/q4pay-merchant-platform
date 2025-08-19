const dbPool = require('../config/db');

const admin = async (req, res, next) => {
    try {
        // We get req.user from the 'protect' middleware which runs first
        const [users] = await dbPool.query('SELECT is_admin FROM merchants WHERE id = ?', [req.user.id]);

        if (users.length > 0 && users[0].is_admin) {
            next(); // User is an admin, proceed
        } else {
            res.status(403).json({ message: 'Not authorized as an admin' });
        }
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
};

module.exports = { admin };
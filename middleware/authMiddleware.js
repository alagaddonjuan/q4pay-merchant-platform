const jwt = require('jsonwebtoken');

const protect = (req, res, next) => {
    let token;
    // The token is sent in the 'Authorization' header like this: 'Bearer <token>'
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        try {
            // Get token from header
            token = req.headers.authorization.split(' ')[1];

            // Verify token
            const decoded = jwt.verify(token, process.env.JWT_SECRET);

            // Attach the user's ID to the request object for other routes to use
            req.user = { id: decoded.id, userID: decoded.userID };
            next(); // Move to the next function/middleware
        } catch (error) {
            res.status(401).json({ message: 'Not authorized, token failed' });
        }
    }

    if (!token) {
        res.status(401).json({ message: 'Not authorized, no token' });
    }
};

module.exports = { protect };
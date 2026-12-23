const { verifyAccessToken } = require('../utils/jwt.util');
const userRepo = require('../auth/repositories/user.repository');

const authenticate = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            message: 'Yêu cầu đăng nhập (Token không tồn tại)'
        });
    }
    const token = authHeader.split(' ')[1];
    let decoded;
    try {
        decoded = verifyAccessToken(token);
    } catch {
        return res.status(401).json({
            success: false,
            message: 'Token hết hạn hoặc không hợp lệ'
        });
    }
    try {
        const user = await userRepo.findAccountState(decoded.userId);
        if (user?.status !== 'ACTIVE') {
            return res.status(403).json({ success: false, message: 'Tài khoản không hoạt động' });
        }
        if ((decoded.authVersion ?? 0) !== user.authVersion) {
            return res.status(401).json({ success: false, message: 'Phiên đăng nhập đã bị thu hồi' });
        }
        req.user = { ...decoded, role: user.role, email: user.email };
        next();
    } catch (error) {
        next(error);
    }
};

const authorize = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user || !allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: 'Bạn không có quyền thực hiện hành động này!'
            });
        }
        next();
    };
};

module.exports = { authenticate, authorize };

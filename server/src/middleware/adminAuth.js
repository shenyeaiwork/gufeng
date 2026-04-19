/**
 * 权限认证中间件
 */

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'gufeng_admin_2026';

/**
 * 检查是否为管理员
 * Header 格式: X-Admin-Key: <password>
 */
function requireAdmin(req, res, next) {
  const adminKey = req.headers['x-admin-key'];
  
  if (!adminKey) {
    return res.status(401).json({ 
      success: false, 
      error: '缺少管理员密钥，请添加 X-Admin-Key Header',
      hint: 'X-Admin-Key: gufeng_admin_2026'
    });
  }
  
  if (adminKey !== ADMIN_PASSWORD) {
    return res.status(403).json({ 
      success: false, 
      error: '管理员密钥错误' 
    });
  }
  
  next();
}

module.exports = { requireAdmin };

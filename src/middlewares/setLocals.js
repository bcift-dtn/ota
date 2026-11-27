const pool = require('../config/db');

const setLocals = async (req, res, next) => {
  try {
    if (req.session?.user?.id) {
      const { rows } = await pool.query(
        `SELECT is_user, is_agent, is_seller, is_admin, is_accounting, is_active
         FROM ota.users
         WHERE id = $1`,
        [req.session.user.id]
      );

      const dbUser = rows[0];
      if (!dbUser || dbUser.is_active === false) {
        return req.session.destroy(() => {
          res.locals.user = null;
          next();
        });
      }

      req.session.user.isUser = dbUser.is_user;
      req.session.user.isAgent = dbUser.is_agent;
      req.session.user.isSeller = dbUser.is_seller;
      req.session.user.isAdmin = dbUser.is_admin;
      req.session.user.isAccounting = dbUser.is_accounting || dbUser.is_admin;
    }

    res.locals.user = req.session?.user || null;
    return next();
  } catch (err) {
    console.error('[SET_LOCALS] Role sync error:', err.message);
    res.locals.user = req.session?.user || null;
    return next();
  }
};

module.exports = setLocals;
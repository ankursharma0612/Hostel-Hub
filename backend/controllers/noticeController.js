import pool from '../config/database.js';

// Get all notices
export const getAllNotices = async (req, res, next) => {
  try {
    const { category, active_only } = req.query;
    
    let query = `SELECT n.*, 
                 u.username as created_by_name
          FROM notices n
          LEFT JOIN users u ON n.created_by = u.user_id
          WHERE 1=1`;
    
    const params = [];
    
    if (category) {
      query += ' AND n.category = ?';
      params.push(category);
    }
    
    if (active_only === 'true') {
      query += ' AND n.is_active = TRUE AND (n.expiry_date IS NULL OR n.expiry_date >= CURDATE())';
    }
    
    query += ' ORDER BY n.published_date DESC, n.priority DESC';
    
    const [notices] = await pool.execute(query, params);
    res.json(notices);
  } catch (error) {
    next(error);
  }
};

// Get notice by ID
export const getNoticeById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [notices] = await pool.execute(
      `SELECT n.*, 
              u.username as created_by_name
       FROM notices n
       LEFT JOIN users u ON n.created_by = u.user_id
       WHERE n.notice_id = ?`,
      [id]
    );

    if (notices.length === 0) {
      return res.status(404).json({ error: 'Notice not found' });
    }

    res.json(notices[0]);
  } catch (error) {
    next(error);
  }
};

// Create notice
export const createNotice = async (req, res, next) => {
  try {
    const { title, content, category, priority, published_date, expiry_date } = req.body;
    const created_by = req.user.user_id;

    const [result] = await pool.execute(
      `INSERT INTO notices 
       (title, content, category, priority, published_date, expiry_date, created_by, is_active) 
       VALUES (?, ?, ?, ?, ?, ?, ?, TRUE)`,
      [
        title,
        content,
        category || 'General',
        priority || 'Medium',
        published_date || new Date().toISOString().split('T')[0],
        expiry_date || null,
        created_by,
      ]
    );

    const [notices] = await pool.execute(
      `SELECT n.*, 
              u.username as created_by_name
       FROM notices n
       LEFT JOIN users u ON n.created_by = u.user_id
       WHERE n.notice_id = ?`,
      [result.insertId]
    );

    res.status(201).json(notices[0]);
  } catch (error) {
    next(error);
  }
};

// Update notice
export const updateNotice = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { title, content, category, priority, published_date, expiry_date, is_active } = req.body;

    const updates = [];
    const values = [];

    if (title !== undefined) {
      updates.push('title = ?');
      values.push(title);
    }
    if (content !== undefined) {
      updates.push('content = ?');
      values.push(content);
    }
    if (category !== undefined) {
      updates.push('category = ?');
      values.push(category);
    }
    if (priority !== undefined) {
      updates.push('priority = ?');
      values.push(priority);
    }
    if (published_date !== undefined) {
      updates.push('published_date = ?');
      values.push(published_date);
    }
    if (expiry_date !== undefined) {
      updates.push('expiry_date = ?');
      values.push(expiry_date);
    }
    if (is_active !== undefined) {
      updates.push('is_active = ?');
      values.push(is_active);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(id);

    await pool.execute(
      `UPDATE notices SET ${updates.join(', ')}, updated_at = NOW() WHERE notice_id = ?`,
      values
    );

    const [notices] = await pool.execute(
      `SELECT n.*, 
              u.username as created_by_name
       FROM notices n
       LEFT JOIN users u ON n.created_by = u.user_id
       WHERE n.notice_id = ?`,
      [id]
    );

    res.json(notices[0]);
  } catch (error) {
    next(error);
  }
};

// Delete notice
export const deleteNotice = async (req, res, next) => {
  try {
    const { id } = req.params;

    const [result] = await pool.execute('DELETE FROM notices WHERE notice_id = ?', [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Notice not found' });
    }

    res.json({ message: 'Notice deleted successfully' });
  } catch (error) {
    next(error);
  }
};

// Get active notices
export const getActiveNotices = async (req, res, next) => {
  try {
    const [notices] = await pool.execute(
      `SELECT n.*, 
              u.username as created_by_name
       FROM notices n
       LEFT JOIN users u ON n.created_by = u.user_id
       WHERE n.is_active = TRUE 
         AND (n.expiry_date IS NULL OR n.expiry_date >= CURDATE())
       ORDER BY n.priority DESC, n.published_date DESC`
    );
    res.json(notices);
  } catch (error) {
    next(error);
  }
};


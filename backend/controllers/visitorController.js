import pool from '../config/database.js';

// Get all visitors
export const getAllVisitors = async (req, res, next) => {
  try {
    const { student_id, active_only } = req.query;
    
    let query = `SELECT v.*, 
                 CONCAT(s.first_name, ' ', s.last_name) as student_name
          FROM visitors v
          JOIN students s ON v.student_id = s.student_id
          WHERE 1=1`;
    
    const params = [];
    
    if (student_id) {
      query += ' AND v.student_id = ?';
      params.push(student_id);
    }
    
    if (active_only === 'true') {
      query += ' AND v.exit_time IS NULL';
    }
    
    query += ' ORDER BY v.entry_time DESC';
    
    const [visitors] = await pool.execute(query, params);
    res.json(visitors);
  } catch (error) {
    next(error);
  }
};

// Get visitor by ID
export const getVisitorById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [visitors] = await pool.execute(
      `SELECT v.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name
       FROM visitors v
       JOIN students s ON v.student_id = s.student_id
       WHERE v.visitor_id = ?`,
      [id]
    );

    if (visitors.length === 0) {
      return res.status(404).json({ error: 'Visitor not found' });
    }

    res.json(visitors[0]);
  } catch (error) {
    next(error);
  }
};

// Register visitor (entry)
export const registerVisitor = async (req, res, next) => {
  try {
    const {
      student_id,
      visitor_name,
      relation,
      phone,
      id_proof_type,
      id_proof_number,
      purpose,
    } = req.body;
    const logged_by = req.user.user_id;

    const [result] = await pool.execute(
      `INSERT INTO visitors 
       (student_id, visitor_name, relation, phone, id_proof_type, id_proof_number, purpose, entry_time, logged_by) 
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), ?)`,
      [student_id, visitor_name, relation, phone, id_proof_type, id_proof_number, purpose, logged_by]
    );

    const [visitors] = await pool.execute(
      `SELECT v.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name
       FROM visitors v
       JOIN students s ON v.student_id = s.student_id
       WHERE v.visitor_id = ?`,
      [result.insertId]
    );

    res.status(201).json(visitors[0]);
  } catch (error) {
    next(error);
  }
};

// Mark visitor exit
export const markExit = async (req, res, next) => {
  try {
    const { id } = req.params;

    const [result] = await pool.execute(
      'UPDATE visitors SET exit_time = NOW() WHERE visitor_id = ? AND exit_time IS NULL',
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Visitor not found or already exited' });
    }

    const [visitors] = await pool.execute(
      `SELECT v.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name
       FROM visitors v
       JOIN students s ON v.student_id = s.student_id
       WHERE v.visitor_id = ?`,
      [id]
    );

    res.json(visitors[0]);
  } catch (error) {
    next(error);
  }
};

// Get active visitors
export const getActiveVisitors = async (req, res, next) => {
  try {
    const [visitors] = await pool.execute(
      `SELECT v.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name
       FROM visitors v
       JOIN students s ON v.student_id = s.student_id
       WHERE v.exit_time IS NULL
       ORDER BY v.entry_time DESC`
    );
    res.json(visitors);
  } catch (error) {
    next(error);
  }
};


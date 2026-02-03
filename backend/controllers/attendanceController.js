import pool from '../config/database.js';

// Get all attendance logs
export const getAllAttendance = async (req, res, next) => {
  try {
    const { student_id, date } = req.query;
    
    let query = `SELECT al.*, 
                 CONCAT(s.first_name, ' ', s.last_name) as student_name
          FROM attendance_logs al
          JOIN students s ON al.student_id = s.student_id
          WHERE 1=1`;
    
    const params = [];
    
    if (student_id) {
      query += ' AND al.student_id = ?';
      params.push(student_id);
    }
    
    if (date) {
      query += ' AND DATE(al.check_in_time) = ?';
      params.push(date);
    }
    
    query += ' ORDER BY al.check_in_time DESC';
    
    const [logs] = await pool.execute(query, params);
    res.json(logs);
  } catch (error) {
    next(error);
  }
};

// Get student attendance
export const getStudentAttendance = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { start_date, end_date } = req.query;
    
    let query = `SELECT al.*, 
                 CONCAT(s.first_name, ' ', s.last_name) as student_name
          FROM attendance_logs al
          JOIN students s ON al.student_id = s.student_id
          WHERE al.student_id = ?`;
    
    const params = [id];
    
    if (start_date) {
      query += ' AND DATE(al.check_in_time) >= ?';
      params.push(start_date);
    }
    
    if (end_date) {
      query += ' AND DATE(al.check_in_time) <= ?';
      params.push(end_date);
    }
    
    query += ' ORDER BY al.check_in_time DESC';
    
    const [logs] = await pool.execute(query, params);
    res.json(logs);
  } catch (error) {
    next(error);
  }
};

// Check in student
export const checkIn = async (req, res, next) => {
  try {
    const { student_id, is_late_night, is_overnight_out, remarks } = req.body;
    const logged_by = req.user.user_id;

    // Check if student has active check-in
    const [active] = await pool.execute(
      'SELECT * FROM attendance_logs WHERE student_id = ? AND check_out_time IS NULL',
      [student_id]
    );

    if (active.length > 0) {
      return res.status(400).json({ error: 'Student already checked in. Please check out first.' });
    }

    // Determine if late night (after 10 PM)
    const now = new Date();
    const hour = now.getHours();
    const isLateNight = is_late_night !== undefined ? is_late_night : hour >= 22;

    const approvalStatus = is_overnight_out ? 'Pending' : 'N/A';

    const [result] = await pool.execute(
      `INSERT INTO attendance_logs 
       (student_id, check_in_time, is_late_night, is_overnight_out, overnight_approval_status, remarks, logged_by) 
       VALUES (?, NOW(), ?, ?, ?, ?, ?)`,
      [student_id, isLateNight, is_overnight_out || false, approvalStatus, remarks, logged_by]
    );

    const [logs] = await pool.execute(
      `SELECT al.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name
       FROM attendance_logs al
       JOIN students s ON al.student_id = s.student_id
       WHERE al.log_id = ?`,
      [result.insertId]
    );

    res.status(201).json(logs[0]);
  } catch (error) {
    next(error);
  }
};

// Check out student
export const checkOut = async (req, res, next) => {
  try {
    const { id } = req.params;
    const logged_by = req.user.user_id;

    const [result] = await pool.execute(
      'UPDATE attendance_logs SET check_out_time = NOW(), logged_by = ? WHERE log_id = ? AND check_out_time IS NULL',
      [logged_by, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Attendance log not found or already checked out' });
    }

    const [logs] = await pool.execute(
      `SELECT al.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name
       FROM attendance_logs al
       JOIN students s ON al.student_id = s.student_id
       WHERE al.log_id = ?`,
      [id]
    );

    res.json(logs[0]);
  } catch (error) {
    next(error);
  }
};

// Approve overnight
export const approveOvernight = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { approved } = req.body; // true or false
    const approved_by = req.user.user_id;

    const approvalStatus = approved ? 'Approved' : 'Rejected';

    const [result] = await pool.execute(
      `UPDATE attendance_logs 
       SET overnight_approval_status = ?, approved_by = ? 
       WHERE log_id = ? AND overnight_approval_status = 'Pending'`,
      [approvalStatus, approved_by, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Attendance log not found or already processed' });
    }

    const [logs] = await pool.execute(
      `SELECT al.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name
       FROM attendance_logs al
       JOIN students s ON al.student_id = s.student_id
       WHERE al.log_id = ?`,
      [id]
    );

    res.json(logs[0]);
  } catch (error) {
    next(error);
  }
};


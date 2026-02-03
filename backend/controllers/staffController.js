import pool from '../config/database.js';
import bcrypt from 'bcryptjs';

// Get all staff
export const getAllStaff = async (req, res, next) => {
  try {
    const [staff] = await pool.execute(
      `SELECT s.*, u.email, u.username 
       FROM staff s
       LEFT JOIN users u ON s.user_id = u.user_id
       ORDER BY s.designation, s.first_name`
    );
    res.json(staff);
  } catch (error) {
    next(error);
  }
};

// Get staff by ID
export const getStaffById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [staff] = await pool.execute(
      `SELECT s.*, u.email, u.username 
       FROM staff s
       LEFT JOIN users u ON s.user_id = u.user_id
       WHERE s.staff_id = ?`,
      [id]
    );

    if (staff.length === 0) {
      return res.status(404).json({ error: 'Staff not found' });
    }

    res.json(staff[0]);
  } catch (error) {
    next(error);
  }
};

// Create staff
export const createStaff = async (req, res, next) => {
  try {
    const {
      employee_id,
      first_name,
      last_name,
      phone,
      email,
      designation,
      department,
      hire_date,
      salary,
      username,
      password,
    } = req.body;

    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      let userId = null;
      if (username && password) {
        const hashedPassword = await bcrypt.hash(password, 10);
        
        // Determine role_id based on designation
        const roleMap = {
          'Admin': 1,
          'Warden': 2,
          'Guard': 3,
          'Maintenance': 4,
          'Clerk': 1, // Admin role
        };
        const roleId = roleMap[designation] || 1;

        const [userResult] = await connection.execute(
          `INSERT INTO users (username, email, password_hash, role_id) 
           VALUES (?, ?, ?, ?)`,
          [username, email || `${username}@hostel.com`, hashedPassword, roleId]
        );
        userId = userResult.insertId;
      }

      const [result] = await connection.execute(
        `INSERT INTO staff 
         (user_id, employee_id, first_name, last_name, phone, email, designation, department, hire_date, salary) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [userId, employee_id, first_name, last_name, phone, email, designation, department, hire_date, salary]
      );

      await connection.commit();
      connection.release();

      const [staff] = await pool.execute(
        `SELECT s.*, u.email, u.username 
         FROM staff s
         LEFT JOIN users u ON s.user_id = u.user_id
         WHERE s.staff_id = ?`,
        [result.insertId]
      );

      res.status(201).json(staff[0]);
    } catch (error) {
      await connection.rollback();
      connection.release();
      throw error;
    }
  } catch (error) {
    next(error);
  }
};

// Update staff
export const updateStaff = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updateFields = req.body;

    const allowedFields = [
      'first_name', 'last_name', 'phone', 'email', 'designation',
      'department', 'salary', 'is_active'
    ];

    const updates = [];
    const values = [];

    for (const field of allowedFields) {
      if (updateFields[field] !== undefined) {
        updates.push(`${field} = ?`);
        values.push(updateFields[field]);
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    values.push(id);

    await pool.execute(
      `UPDATE staff SET ${updates.join(', ')}, updated_at = NOW() WHERE staff_id = ?`,
      values
    );

    const [staff] = await pool.execute(
      `SELECT s.*, u.email, u.username 
       FROM staff s
       LEFT JOIN users u ON s.user_id = u.user_id
       WHERE s.staff_id = ?`,
      [id]
    );

    res.json(staff[0]);
  } catch (error) {
    next(error);
  }
};

// Delete staff (soft delete by setting is_active to false)
export const deleteStaff = async (req, res, next) => {
  try {
    const { id } = req.params;

    const [result] = await pool.execute(
      'UPDATE staff SET is_active = FALSE, updated_at = NOW() WHERE staff_id = ?',
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Staff not found' });
    }

    res.json({ message: 'Staff deactivated successfully' });
  } catch (error) {
    next(error);
  }
};


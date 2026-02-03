import pool from '../config/database.js';
import bcrypt from 'bcryptjs';

// Get all students
export const getAllStudents = async (req, res, next) => {
  try {
    const [students] = await pool.execute(
      `SELECT s.*, u.email 
       FROM students s 
       LEFT JOIN users u ON s.user_id = u.user_id 
       ORDER BY s.created_at DESC`
    );
    res.json(students);
  } catch (error) {
    next(error);
  }
};

// Get student by ID
export const getStudentById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [students] = await pool.execute(
      `SELECT s.*, u.email 
       FROM students s 
       LEFT JOIN users u ON s.user_id = u.user_id 
       WHERE s.student_id = ?`,
      [id]
    );

    if (students.length === 0) {
      return res.status(404).json({ error: 'Student not found' });
    }

    res.json(students[0]);
  } catch (error) {
    next(error);
  }
};

// Create student
export const createStudent = async (req, res, next) => {
  try {
    const {
      enrollment_number,
      first_name,
      last_name,
      date_of_birth,
      gender,
      phone,
      address,
      emergency_contact_name,
      emergency_contact_phone,
      course,
      semester,
      academic_year,
      id_proof_type,
      id_proof_number,
      email,
      username,
      password,
    } = req.body;

    // Start transaction
    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      // Create user account if username/password provided
      let userId = null;
      if (username && password) {
        const hashedPassword = await bcrypt.hash(password, 10);
        const [userResult] = await connection.execute(
          `INSERT INTO users (username, email, password_hash, role_id) 
           VALUES (?, ?, ?, 5)`,
          [username, email || `${username}@university.edu`, hashedPassword]
        );
        userId = userResult.insertId;
      }

      // Create student record
      const [result] = await connection.execute(
        `INSERT INTO students (
          user_id, enrollment_number, first_name, last_name, date_of_birth, 
          gender, phone, address, emergency_contact_name, emergency_contact_phone,
          course, semester, academic_year, id_proof_type, id_proof_number, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`,
        [
          userId,
          enrollment_number,
          first_name,
          last_name,
          date_of_birth,
          gender,
          phone,
          address,
          emergency_contact_name,
          emergency_contact_phone,
          course,
          semester,
          academic_year,
          id_proof_type,
          id_proof_number,
        ]
      );

      await connection.commit();
      connection.release();

      // Get created student
      const [students] = await pool.execute(
        `SELECT s.*, u.email 
         FROM students s 
         LEFT JOIN users u ON s.user_id = u.user_id 
         WHERE s.student_id = ?`,
        [result.insertId]
      );

      res.status(201).json(students[0]);
    } catch (error) {
      await connection.rollback();
      connection.release();
      throw error;
    }
  } catch (error) {
    next(error);
  }
};

// Update student
export const updateStudent = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updateFields = req.body;

    // Build dynamic update query
    const allowedFields = [
      'first_name', 'last_name', 'date_of_birth', 'gender', 'phone', 'address',
      'emergency_contact_name', 'emergency_contact_phone', 'course', 'semester',
      'academic_year', 'status'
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
      `UPDATE students SET ${updates.join(', ')}, updated_at = NOW() WHERE student_id = ?`,
      values
    );

    // Get updated student
    const [students] = await pool.execute(
      `SELECT s.*, u.email 
       FROM students s 
       LEFT JOIN users u ON s.user_id = u.user_id 
       WHERE s.student_id = ?`,
      [id]
    );

    res.json(students[0]);
  } catch (error) {
    next(error);
  }
};

// Search students
export const searchStudents = async (req, res, next) => {
  try {
    const { query } = req.query;

    if (!query) {
      return res.json([]);
    }

    const searchTerm = `%${query}%`;
    const [students] = await pool.execute(
      `SELECT s.*, u.email 
       FROM students s 
       LEFT JOIN users u ON s.user_id = u.user_id 
       WHERE s.first_name LIKE ? 
          OR s.last_name LIKE ? 
          OR s.enrollment_number LIKE ?
       ORDER BY s.first_name, s.last_name`,
      [searchTerm, searchTerm, searchTerm]
    );

    res.json(students);
  } catch (error) {
    next(error);
  }
};


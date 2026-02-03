import pool from '../config/database.js';

// Get all complaints
export const getAllComplaints = async (req, res, next) => {
  try {
    const { status, category_id, student_id } = req.query;
    
    let query = `SELECT c.*, 
                CONCAT(s.first_name, ' ', s.last_name) as student_name,
                cc.category_name,
                r.room_number
         FROM complaints c
         JOIN students s ON c.student_id = s.student_id
         JOIN complaint_categories cc ON c.category_id = cc.category_id
         LEFT JOIN rooms r ON c.room_id = r.room_id
         WHERE 1=1`;
    
    const params = [];
    
    if (status) {
      query += ' AND c.status = ?';
      params.push(status);
    }
    
    if (category_id) {
      query += ' AND c.category_id = ?';
      params.push(category_id);
    }
    
    if (student_id) {
      query += ' AND c.student_id = ?';
      params.push(student_id);
    }
    
    query += ' ORDER BY c.reported_date DESC';
    
    const [complaints] = await pool.execute(query, params);
    res.json(complaints);
  } catch (error) {
    next(error);
  }
};

// Get complaint by ID
export const getComplaintById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [complaints] = await pool.execute(
      `SELECT c.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name,
              cc.category_name,
              r.room_number
       FROM complaints c
       JOIN students s ON c.student_id = s.student_id
       JOIN complaint_categories cc ON c.category_id = cc.category_id
       LEFT JOIN rooms r ON c.room_id = r.room_id
       WHERE c.complaint_id = ?`,
      [id]
    );

    if (complaints.length === 0) {
      return res.status(404).json({ error: 'Complaint not found' });
    }

    // Get assignments
    const [assignments] = await pool.execute(
      `SELECT ca.*, 
              CONCAT(st.first_name, ' ', st.last_name) as staff_name
       FROM complaint_assignments ca
       JOIN staff st ON ca.staff_id = st.staff_id
       WHERE ca.complaint_id = ?`,
      [id]
    );

    res.json({ ...complaints[0], assignments });
  } catch (error) {
    next(error);
  }
};

// Create complaint
export const createComplaint = async (req, res, next) => {
  try {
    const { student_id, category_id, title, description, room_id, priority } = req.body;

    const [result] = await pool.execute(
      `INSERT INTO complaints 
       (student_id, category_id, title, description, room_id, priority, status) 
       VALUES (?, ?, ?, ?, ?, ?, 'Pending')`,
      [student_id, category_id, title, description, room_id || null, priority || 'Medium']
    );

    const [complaints] = await pool.execute(
      `SELECT c.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name,
              cc.category_name,
              r.room_number
       FROM complaints c
       JOIN students s ON c.student_id = s.student_id
       JOIN complaint_categories cc ON c.category_id = cc.category_id
       LEFT JOIN rooms r ON c.room_id = r.room_id
       WHERE c.complaint_id = ?`,
      [result.insertId]
    );

    res.status(201).json(complaints[0]);
  } catch (error) {
    next(error);
  }
};

// Update complaint
export const updateComplaint = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, resolution_notes, priority } = req.body;

    const updates = [];
    const values = [];

    if (status !== undefined) {
      updates.push('status = ?');
      values.push(status);
      if (status === 'Resolved') {
        updates.push('resolved_date = NOW()');
      }
    }

    if (resolution_notes !== undefined) {
      updates.push('resolution_notes = ?');
      values.push(resolution_notes);
    }

    if (priority !== undefined) {
      updates.push('priority = ?');
      values.push(priority);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(id);

    await pool.execute(
      `UPDATE complaints SET ${updates.join(', ')}, updated_at = NOW() WHERE complaint_id = ?`,
      values
    );

    const [complaints] = await pool.execute(
      `SELECT c.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name,
              cc.category_name,
              r.room_number
       FROM complaints c
       JOIN students s ON c.student_id = s.student_id
       JOIN complaint_categories cc ON c.category_id = cc.category_id
       LEFT JOIN rooms r ON c.room_id = r.room_id
       WHERE c.complaint_id = ?`,
      [id]
    );

    res.json(complaints[0]);
  } catch (error) {
    next(error);
  }
};

// Assign complaint to staff
export const assignComplaint = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { staff_id } = req.body;
    const assigned_by = req.user.user_id;

    // Check if complaint exists
    const [complaints] = await pool.execute(
      'SELECT * FROM complaints WHERE complaint_id = ?',
      [id]
    );

    if (complaints.length === 0) {
      return res.status(404).json({ error: 'Complaint not found' });
    }

    // Create or update assignment
    const [existing] = await pool.execute(
      'SELECT * FROM complaint_assignments WHERE complaint_id = ? AND status != "Completed"',
      [id]
    );

    if (existing.length > 0) {
      await pool.execute(
        `UPDATE complaint_assignments 
         SET staff_id = ?, assigned_by = ?, assigned_date = NOW(), status = 'Assigned' 
         WHERE assignment_id = ?`,
        [staff_id, assigned_by, existing[0].assignment_id]
      );
    } else {
      await pool.execute(
        `INSERT INTO complaint_assignments 
         (complaint_id, staff_id, assigned_by, status) 
         VALUES (?, ?, ?, 'Assigned')`,
        [id, staff_id, assigned_by]
      );
    }

    // Update complaint status
    await pool.execute(
      'UPDATE complaints SET status = "In Progress" WHERE complaint_id = ?',
      [id]
    );

    const [updated] = await pool.execute(
      `SELECT c.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name,
              cc.category_name,
              r.room_number
       FROM complaints c
       JOIN students s ON c.student_id = s.student_id
       JOIN complaint_categories cc ON c.category_id = cc.category_id
       LEFT JOIN rooms r ON c.room_id = r.room_id
       WHERE c.complaint_id = ?`,
      [id]
    );

    res.json(updated[0]);
  } catch (error) {
    next(error);
  }
};

// Get complaint categories
export const getCategories = async (req, res, next) => {
  try {
    const [categories] = await pool.execute(
      'SELECT * FROM complaint_categories WHERE is_active = TRUE ORDER BY category_name'
    );
    res.json(categories);
  } catch (error) {
    next(error);
  }
};


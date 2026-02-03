import pool from '../config/database.js';

// Get all allocations
export const getAllAllocations = async (req, res, next) => {
  try {
    const [allocations] = await pool.execute(
      `SELECT ra.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name,
              r.room_number
       FROM room_allocations ra
       JOIN students s ON ra.student_id = s.student_id
       JOIN rooms r ON ra.room_id = r.room_id
       ORDER BY ra.created_at DESC`
    );
    res.json(allocations);
  } catch (error) {
    next(error);
  }
};

// Create allocation
export const createAllocation = async (req, res, next) => {
  try {
    const { student_id, room_id, entry_date, remarks } = req.body;
    const allocated_by = req.user.user_id;

    // Check if room has capacity
    const [rooms] = await pool.execute(
      'SELECT capacity, current_occupancy FROM rooms WHERE room_id = ?',
      [room_id]
    );

    if (rooms.length === 0) {
      return res.status(404).json({ error: 'Room not found' });
    }

    if (rooms[0].current_occupancy >= rooms[0].capacity) {
      return res.status(400).json({ error: 'Room is at full capacity' });
    }

    // Check if student already has active allocation
    const [existing] = await pool.execute(
      `SELECT * FROM room_allocations 
       WHERE student_id = ? AND allocation_status = 'Active'`,
      [student_id]
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: 'Student already has an active room allocation' });
    }

    const [result] = await pool.execute(
      `INSERT INTO room_allocations 
       (student_id, room_id, entry_date, allocated_by, approval_status) 
       VALUES (?, ?, ?, ?, 'Pending')`,
      [student_id, room_id, entry_date || new Date().toISOString().split('T')[0], allocated_by]
    );

    // Get created allocation with details
    const [allocations] = await pool.execute(
      `SELECT ra.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name,
              r.room_number
       FROM room_allocations ra
       JOIN students s ON ra.student_id = s.student_id
       JOIN rooms r ON ra.room_id = r.room_id
       WHERE ra.allocation_id = ?`,
      [result.insertId]
    );

    res.status(201).json(allocations[0]);
  } catch (error) {
    next(error);
  }
};

// Approve allocation
export const approveAllocation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const approved_by = req.user.user_id;

    const [result] = await pool.execute(
      `UPDATE room_allocations 
       SET approval_status = 'Approved', approved_by = ? 
       WHERE allocation_id = ? AND approval_status = 'Pending'`,
      [approved_by, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Allocation not found or already processed' });
    }

    // Update allocation status to Active
    await pool.execute(
      `UPDATE room_allocations 
       SET allocation_status = 'Active' 
       WHERE allocation_id = ?`,
      [id]
    );

    // Get updated allocation
    const [allocations] = await pool.execute(
      `SELECT ra.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name,
              r.room_number
       FROM room_allocations ra
       JOIN students s ON ra.student_id = s.student_id
       JOIN rooms r ON ra.room_id = r.room_id
       WHERE ra.allocation_id = ?`,
      [id]
    );

    res.json(allocations[0]);
  } catch (error) {
    next(error);
  }
};


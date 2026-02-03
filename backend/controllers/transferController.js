import pool from '../config/database.js';

// Get all transfers
export const getAllTransfers = async (req, res, next) => {
  try {
    const [transfers] = await pool.execute(
      `SELECT rt.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name,
              r1.room_number as from_room_number,
              r2.room_number as to_room_number
       FROM room_transfers rt
       JOIN students s ON rt.student_id = s.student_id
       JOIN rooms r1 ON rt.from_room_id = r1.room_id
       JOIN rooms r2 ON rt.to_room_id = r2.room_id
       ORDER BY rt.created_at DESC`
    );
    res.json(transfers);
  } catch (error) {
    next(error);
  }
};

// Get transfer by ID
export const getTransferById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [transfers] = await pool.execute(
      `SELECT rt.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name,
              r1.room_number as from_room_number,
              r2.room_number as to_room_number
       FROM room_transfers rt
       JOIN students s ON rt.student_id = s.student_id
       JOIN rooms r1 ON rt.from_room_id = r1.room_id
       JOIN rooms r2 ON rt.to_room_id = r2.room_id
       WHERE rt.transfer_id = ?`,
      [id]
    );

    if (transfers.length === 0) {
      return res.status(404).json({ error: 'Transfer not found' });
    }

    res.json(transfers[0]);
  } catch (error) {
    next(error);
  }
};

// Create transfer request
export const createTransfer = async (req, res, next) => {
  try {
    const { student_id, from_room_id, to_room_id, reason } = req.body;
    const requested_by = req.user.user_id;

    // Validate rooms are different
    if (from_room_id === to_room_id) {
      return res.status(400).json({ error: 'From and to rooms cannot be the same' });
    }

    // Check if student has active allocation in from_room
    const [allocations] = await pool.execute(
      `SELECT * FROM room_allocations 
       WHERE student_id = ? AND room_id = ? AND allocation_status = 'Active'`,
      [student_id, from_room_id]
    );

    if (allocations.length === 0) {
      return res.status(400).json({ error: 'Student does not have active allocation in the source room' });
    }

    // Check if to_room has capacity
    const [rooms] = await pool.execute(
      'SELECT capacity, current_occupancy FROM rooms WHERE room_id = ?',
      [to_room_id]
    );

    if (rooms.length === 0) {
      return res.status(404).json({ error: 'Destination room not found' });
    }

    if (rooms[0].current_occupancy >= rooms[0].capacity) {
      return res.status(400).json({ error: 'Destination room is at full capacity' });
    }

    const [result] = await pool.execute(
      `INSERT INTO room_transfers 
       (student_id, from_room_id, to_room_id, transfer_date, reason, requested_by, approval_status) 
       VALUES (?, ?, ?, CURDATE(), ?, ?, 'Pending')`,
      [student_id, from_room_id, to_room_id, reason, requested_by]
    );

    // Get created transfer
    const [transfers] = await pool.execute(
      `SELECT rt.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name,
              r1.room_number as from_room_number,
              r2.room_number as to_room_number
       FROM room_transfers rt
       JOIN students s ON rt.student_id = s.student_id
       JOIN rooms r1 ON rt.from_room_id = r1.room_id
       JOIN rooms r2 ON rt.to_room_id = r2.room_id
       WHERE rt.transfer_id = ?`,
      [result.insertId]
    );

    res.status(201).json(transfers[0]);
  } catch (error) {
    next(error);
  }
};

// Approve transfer
export const approveTransfer = async (req, res, next) => {
  try {
    const { id } = req.params;
    const approved_by = req.user.user_id;

    // Get transfer details
    const [transfers] = await pool.execute(
      'SELECT * FROM room_transfers WHERE transfer_id = ? AND approval_status = "Pending"',
      [id]
    );

    if (transfers.length === 0) {
      return res.status(404).json({ error: 'Transfer not found or already processed' });
    }

    const transfer = transfers[0];

    // Start transaction
    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      // Update transfer status
      await connection.execute(
        `UPDATE room_transfers 
         SET approval_status = 'Approved', approved_by = ? 
         WHERE transfer_id = ?`,
        [approved_by, id]
      );

      // End current allocation
      await connection.execute(
        `UPDATE room_allocations 
         SET allocation_status = 'Completed', exit_date = CURDATE() 
         WHERE student_id = ? AND room_id = ? AND allocation_status = 'Active'`,
        [transfer.student_id, transfer.from_room_id]
      );

      // Create new allocation
      await connection.execute(
        `INSERT INTO room_allocations 
         (student_id, room_id, entry_date, allocated_by, approved_by, approval_status, allocation_status) 
         VALUES (?, ?, CURDATE(), ?, ?, 'Approved', 'Active')`,
        [transfer.student_id, transfer.to_room_id, approved_by, approved_by]
      );

      await connection.commit();
      connection.release();

      // Get updated transfer
      const [updated] = await pool.execute(
        `SELECT rt.*, 
                CONCAT(s.first_name, ' ', s.last_name) as student_name,
                r1.room_number as from_room_number,
                r2.room_number as to_room_number
         FROM room_transfers rt
         JOIN students s ON rt.student_id = s.student_id
         JOIN rooms r1 ON rt.from_room_id = r1.room_id
         JOIN rooms r2 ON rt.to_room_id = r2.room_id
         WHERE rt.transfer_id = ?`,
        [id]
      );

      res.json(updated[0]);
    } catch (error) {
      await connection.rollback();
      connection.release();
      throw error;
    }
  } catch (error) {
    next(error);
  }
};

// Reject transfer
export const rejectTransfer = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;
    const approved_by = req.user.user_id;

    const [result] = await pool.execute(
      `UPDATE room_transfers 
       SET approval_status = 'Rejected', approved_by = ?, remarks = ? 
       WHERE transfer_id = ? AND approval_status = 'Pending'`,
      [approved_by, remarks || 'Transfer rejected', id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Transfer not found or already processed' });
    }

    const [transfers] = await pool.execute(
      `SELECT rt.*, 
              CONCAT(s.first_name, ' ', s.last_name) as student_name,
              r1.room_number as from_room_number,
              r2.room_number as to_room_number
       FROM room_transfers rt
       JOIN students s ON rt.student_id = s.student_id
       JOIN rooms r1 ON rt.from_room_id = r1.room_id
       JOIN rooms r2 ON rt.to_room_id = r2.room_id
       WHERE rt.transfer_id = ?`,
      [id]
    );

    res.json(transfers[0]);
  } catch (error) {
    next(error);
  }
};


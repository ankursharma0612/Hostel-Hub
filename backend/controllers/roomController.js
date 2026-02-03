import pool from '../config/database.js';

// Get all rooms
export const getAllRooms = async (req, res, next) => {
  try {
    const [rooms] = await pool.execute(
      `SELECT r.*, b.block_name, f.floor_number 
       FROM rooms r 
       JOIN hostel_blocks b ON r.block_id = b.block_id 
       JOIN floors f ON r.floor_id = f.floor_id 
       ORDER BY b.block_name, f.floor_number, r.room_number`
    );
    res.json(rooms);
  } catch (error) {
    next(error);
  }
};

// Get vacant rooms
export const getVacantRooms = async (req, res, next) => {
  try {
    const { block_id, floor_id } = req.query;

    let query = `SELECT r.*, b.block_name, f.floor_number 
                 FROM rooms r 
                 JOIN hostel_blocks b ON r.block_id = b.block_id 
                 JOIN floors f ON r.floor_id = f.floor_id 
                 WHERE r.status = 'Available' 
                   AND r.current_occupancy < r.capacity`;

    const params = [];

    if (block_id) {
      query += ' AND r.block_id = ?';
      params.push(block_id);
    }

    if (floor_id) {
      query += ' AND r.floor_id = ?';
      params.push(floor_id);
    }

    query += ' ORDER BY b.block_name, f.floor_number, r.room_number';

    const [rooms] = await pool.execute(query, params);
    res.json(rooms);
  } catch (error) {
    next(error);
  }
};

// Get room by ID
export const getRoomById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [rooms] = await pool.execute(
      `SELECT r.*, b.block_name, f.floor_number 
       FROM rooms r 
       JOIN hostel_blocks b ON r.block_id = b.block_id 
       JOIN floors f ON r.floor_id = f.floor_id 
       WHERE r.room_id = ?`,
      [id]
    );

    if (rooms.length === 0) {
      return res.status(404).json({ error: 'Room not found' });
    }

    res.json(rooms[0]);
  } catch (error) {
    next(error);
  }
};

// Create room
export const createRoom = async (req, res, next) => {
  try {
    const { block_id, floor_id, room_number, capacity, room_type, amenities } = req.body;

    const [result] = await pool.execute(
      `INSERT INTO rooms (block_id, floor_id, room_number, capacity, room_type, amenities, status) 
       VALUES (?, ?, ?, ?, ?, ?, 'Available')`,
      [block_id, floor_id, room_number, capacity, room_type || 'Double', amenities]
    );

    const [rooms] = await pool.execute(
      `SELECT r.*, b.block_name, f.floor_number 
       FROM rooms r 
       JOIN hostel_blocks b ON r.block_id = b.block_id 
       JOIN floors f ON r.floor_id = f.floor_id 
       WHERE r.room_id = ?`,
      [result.insertId]
    );

    res.status(201).json(rooms[0]);
  } catch (error) {
    next(error);
  }
};

// Update room
export const updateRoom = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { capacity, room_type, amenities, status } = req.body;

    const updates = [];
    const values = [];

    if (capacity !== undefined) {
      updates.push('capacity = ?');
      values.push(capacity);
    }
    if (room_type !== undefined) {
      updates.push('room_type = ?');
      values.push(room_type);
    }
    if (amenities !== undefined) {
      updates.push('amenities = ?');
      values.push(amenities);
    }
    if (status !== undefined) {
      updates.push('status = ?');
      values.push(status);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(id);

    await pool.execute(
      `UPDATE rooms SET ${updates.join(', ')}, updated_at = NOW() WHERE room_id = ?`,
      values
    );

    const [rooms] = await pool.execute(
      `SELECT r.*, b.block_name, f.floor_number 
       FROM rooms r 
       JOIN hostel_blocks b ON r.block_id = b.block_id 
       JOIN floors f ON r.floor_id = f.floor_id 
       WHERE r.room_id = ?`,
      [id]
    );

    res.json(rooms[0]);
  } catch (error) {
    next(error);
  }
};


import pool from '../config/database.js';

// Get all inventory items
export const getAllItems = async (req, res, next) => {
  try {
    const [items] = await pool.execute(
      'SELECT * FROM inventory_items WHERE is_active = TRUE ORDER BY item_name'
    );
    res.json(items);
  } catch (error) {
    next(error);
  }
};

// Get room inventory
export const getRoomInventory = async (req, res, next) => {
  try {
    const { room_id } = req.params;
    const [inventory] = await pool.execute(
      `SELECT ri.*, 
              ii.item_name, ii.item_type, ii.unit_price,
              r.room_number
       FROM room_inventory ri
       JOIN inventory_items ii ON ri.item_id = ii.item_id
       JOIN rooms r ON ri.room_id = r.room_id
       WHERE ri.room_id = ?
       ORDER BY ii.item_name`,
      [room_id]
    );
    res.json(inventory);
  } catch (error) {
    next(error);
  }
};

// Add item to room
export const addItemToRoom = async (req, res, next) => {
  try {
    const { room_id, item_id, quantity, condition_status } = req.body;

    // Check if item already exists in room
    const [existing] = await pool.execute(
      'SELECT * FROM room_inventory WHERE room_id = ? AND item_id = ?',
      [room_id, item_id]
    );

    if (existing.length > 0) {
      // Update quantity
      await pool.execute(
        'UPDATE room_inventory SET quantity = quantity + ?, last_checked = CURDATE() WHERE room_inventory_id = ?',
        [quantity, existing[0].room_inventory_id]
      );
    } else {
      // Insert new
      await pool.execute(
        `INSERT INTO room_inventory 
         (room_id, item_id, quantity, condition_status, last_checked) 
         VALUES (?, ?, ?, ?, CURDATE())`,
        [room_id, item_id, quantity, condition_status || 'Good']
      );
    }

    const [inventory] = await pool.execute(
      `SELECT ri.*, 
              ii.item_name, ii.item_type, ii.unit_price,
              r.room_number
       FROM room_inventory ri
       JOIN inventory_items ii ON ri.item_id = ii.item_id
       JOIN rooms r ON ri.room_id = r.room_id
       WHERE ri.room_id = ? AND ri.item_id = ?`,
      [room_id, item_id]
    );

    res.status(201).json(inventory[0]);
  } catch (error) {
    next(error);
  }
};

// Update room inventory
export const updateRoomInventory = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { quantity, condition_status, notes } = req.body;

    const updates = [];
    const values = [];

    if (quantity !== undefined) {
      updates.push('quantity = ?');
      values.push(quantity);
    }
    if (condition_status !== undefined) {
      updates.push('condition_status = ?');
      values.push(condition_status);
    }
    if (notes !== undefined) {
      updates.push('notes = ?');
      values.push(notes);
    }
    if (updates.length > 0) {
      updates.push('last_checked = CURDATE()');
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(id);

    await pool.execute(
      `UPDATE room_inventory SET ${updates.join(', ')} WHERE room_inventory_id = ?`,
      values
    );

    const [inventory] = await pool.execute(
      `SELECT ri.*, 
              ii.item_name, ii.item_type, ii.unit_price,
              r.room_number
       FROM room_inventory ri
       JOIN inventory_items ii ON ri.item_id = ii.item_id
       JOIN rooms r ON ri.room_id = r.room_id
       WHERE ri.room_inventory_id = ?`,
      [id]
    );

    res.json(inventory[0]);
  } catch (error) {
    next(error);
  }
};

// Report damage
export const reportDamage = async (req, res, next) => {
  try {
    const { room_inventory_id, student_id, damage_type, damage_description, replacement_cost } = req.body;
    const reported_by = req.user.user_id;

    const [result] = await pool.execute(
      `INSERT INTO inventory_damage_log 
       (room_inventory_id, student_id, damage_type, damage_description, replacement_cost, reported_by, status) 
       VALUES (?, ?, ?, ?, ?, ?, 'Reported')`,
      [room_inventory_id, student_id || null, damage_type, damage_description, replacement_cost || null, reported_by]
    );

    const [damages] = await pool.execute(
      `SELECT idl.*, 
              ri.room_id,
              r.room_number,
              ii.item_name,
              CONCAT(s.first_name, ' ', s.last_name) as student_name
       FROM inventory_damage_log idl
       JOIN room_inventory ri ON idl.room_inventory_id = ri.room_inventory_id
       JOIN rooms r ON ri.room_id = r.room_id
       JOIN inventory_items ii ON ri.item_id = ii.item_id
       LEFT JOIN students s ON idl.student_id = s.student_id
       WHERE idl.damage_id = ?`,
      [result.insertId]
    );

    res.status(201).json(damages[0]);
  } catch (error) {
    next(error);
  }
};

// Get damage reports
export const getDamageReports = async (req, res, next) => {
  try {
    const { status, room_id } = req.query;
    
    let query = `SELECT idl.*, 
                 ri.room_id,
                 r.room_number,
                 ii.item_name,
                 CONCAT(s.first_name, ' ', s.last_name) as student_name
          FROM inventory_damage_log idl
          JOIN room_inventory ri ON idl.room_inventory_id = ri.room_inventory_id
          JOIN rooms r ON ri.room_id = r.room_id
          JOIN inventory_items ii ON ri.item_id = ii.item_id
          LEFT JOIN students s ON idl.student_id = s.student_id
          WHERE 1=1`;
    
    const params = [];
    
    if (status) {
      query += ' AND idl.status = ?';
      params.push(status);
    }
    
    if (room_id) {
      query += ' AND ri.room_id = ?';
      params.push(room_id);
    }
    
    query += ' ORDER BY idl.reported_date DESC';
    
    const [damages] = await pool.execute(query, params);
    res.json(damages);
  } catch (error) {
    next(error);
  }
};

// Update damage status
export const updateDamageStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;
    const resolved_by = req.user.user_id;

    const updates = ['status = ?'];
    const values = [status];

    if (status === 'Resolved' || status === 'Replaced' || status === 'Charged') {
      updates.push('resolved_date = NOW()');
      updates.push('resolved_by = ?');
      values.push(resolved_by);
    }

    if (notes) {
      updates.push('notes = ?');
      values.push(notes);
    }

    values.push(id);

    await pool.execute(
      `UPDATE inventory_damage_log SET ${updates.join(', ')} WHERE damage_id = ?`,
      values
    );

    const [damages] = await pool.execute(
      `SELECT idl.*, 
              ri.room_id,
              r.room_number,
              ii.item_name,
              CONCAT(s.first_name, ' ', s.last_name) as student_name
       FROM inventory_damage_log idl
       JOIN room_inventory ri ON idl.room_inventory_id = ri.room_inventory_id
       JOIN rooms r ON ri.room_id = r.room_id
       JOIN inventory_items ii ON ri.item_id = ii.item_id
       LEFT JOIN students s ON idl.student_id = s.student_id
       WHERE idl.damage_id = ?`,
      [id]
    );

    res.json(damages[0]);
  } catch (error) {
    next(error);
  }
};


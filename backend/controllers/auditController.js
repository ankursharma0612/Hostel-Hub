import pool from '../config/database.js';

// Get all audit logs
export const getAllAuditLogs = async (req, res, next) => {
  try {
    const { user_id, action_type, table_name, start_date, end_date } = req.query;
    
    let query = `SELECT al.*, 
                 u.username
          FROM audit_logs al
          LEFT JOIN users u ON al.user_id = u.user_id
          WHERE 1=1`;
    
    const params = [];
    
    if (user_id) {
      query += ' AND al.user_id = ?';
      params.push(user_id);
    }
    
    if (action_type) {
      query += ' AND al.action_type = ?';
      params.push(action_type);
    }
    
    if (table_name) {
      query += ' AND al.table_name = ?';
      params.push(table_name);
    }
    
    if (start_date) {
      query += ' AND DATE(al.action_timestamp) >= ?';
      params.push(start_date);
    }
    
    if (end_date) {
      query += ' AND DATE(al.action_timestamp) <= ?';
      params.push(end_date);
    }
    
    query += ' ORDER BY al.action_timestamp DESC LIMIT 1000';
    
    const [logs] = await pool.execute(query, params);
    res.json(logs);
  } catch (error) {
    next(error);
  }
};

// Get audit log by ID
export const getAuditLogById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [logs] = await pool.execute(
      `SELECT al.*, 
              u.username
       FROM audit_logs al
       LEFT JOIN users u ON al.user_id = u.user_id
       WHERE al.audit_id = ?`,
      [id]
    );

    if (logs.length === 0) {
      return res.status(404).json({ error: 'Audit log not found' });
    }

    res.json(logs[0]);
  } catch (error) {
    next(error);
  }
};

// Helper function to create audit log (can be used by other controllers)
export const createAuditLog = async (userId, actionType, tableName, recordId, oldValues, newValues, req) => {
  try {
    const ipAddress = req?.ip || req?.connection?.remoteAddress;
    const userAgent = req?.get('user-agent');

    await pool.execute(
      `INSERT INTO audit_logs 
       (user_id, action_type, table_name, record_id, old_values, new_values, ip_address, user_agent) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        actionType,
        tableName,
        recordId,
        oldValues ? JSON.stringify(oldValues) : null,
        newValues ? JSON.stringify(newValues) : null,
        ipAddress,
        userAgent,
      ]
    );
  } catch (error) {
    console.error('Error creating audit log:', error);
    // Don't throw - audit logging should not break main operations
  }
};


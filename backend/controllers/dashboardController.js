import pool from '../config/database.js';

// Get dashboard statistics
export const getDashboardStats = async (req, res, next) => {
  try {
    const role = req.user.role_name;

    // Get basic stats
    const [students] = await pool.execute(
      `SELECT 
        COUNT(*) as total_students,
        SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active_students
       FROM students`
    );

    const [rooms] = await pool.execute(
      `SELECT 
        COUNT(*) as total_rooms,
        SUM(CASE WHEN status = 'Occupied' THEN 1 ELSE 0 END) as occupied_rooms,
        SUM(CASE WHEN status = 'Available' AND current_occupancy < capacity THEN 1 ELSE 0 END) as vacant_rooms
       FROM rooms`
    );

    const [complaints] = await pool.execute(
      `SELECT COUNT(*) as pending_complaints 
       FROM complaints 
       WHERE status = 'Pending'`
    );

    const [allocations] = await pool.execute(
      `SELECT COUNT(*) as pending_approvals 
       FROM room_allocations 
       WHERE approval_status = 'Pending'`
    );

    // Get pending dues count
    const [dues] = await pool.execute(
      `SELECT COUNT(DISTINCT student_id) as pending_dues_count
       FROM (
         SELECT 
           fs.fee_id,
           fp.student_id,
           (fs.amount - COALESCE(SUM(CASE WHEN fp.payment_status = 'Completed' THEN fp.amount_paid ELSE 0 END), 0)) as pending_amount
         FROM fee_structure fs
         LEFT JOIN fee_payments fp ON fs.fee_id = fp.fee_id
         WHERE fs.is_active = TRUE
         GROUP BY fs.fee_id, fp.student_id, fs.amount
         HAVING pending_amount > 0
       ) as pending`
    );

    // Get recent visitors (last 24 hours)
    const [visitors] = await pool.execute(
      `SELECT COUNT(*) as recent_visitors 
       FROM visitors 
       WHERE entry_time >= DATE_SUB(NOW(), INTERVAL 24 HOUR)`
    );

    const stats = {
      total_students: students[0].total_students || 0,
      active_students: students[0].active_students || 0,
      total_rooms: rooms[0].total_rooms || 0,
      occupied_rooms: rooms[0].occupied_rooms || 0,
      vacant_rooms: rooms[0].vacant_rooms || 0,
      pending_complaints: complaints[0].pending_complaints || 0,
      pending_approvals: allocations[0].pending_approvals || 0,
      pending_dues: dues[0].pending_dues_count || 0,
      recent_visitors: visitors[0].recent_visitors || 0,
    };

    res.json(stats);
  } catch (error) {
    next(error);
  }
};


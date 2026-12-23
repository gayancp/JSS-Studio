import express from 'express';
import { getUsers, getUserById, updateUser, updateUserAccess, deleteUser } from '../controllers/userController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = express.Router();
router.use(protect);

router.route('/').get(getUsers);
router.route('/:id')
    .get(getUserById)
    .put(authorize('admin'), updateUser)
    .delete(authorize('admin'), deleteUser);

router.patch('/:id/access', authorize('admin'), updateUserAccess);

export default router;
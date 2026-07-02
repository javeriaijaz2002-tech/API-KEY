const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { requireSession } = require('../middleware/sessionAuth');
const keysController = require('../controllers/keysController');

const router = express.Router();

router.use(requireSession);

router.post('/', asyncHandler(keysController.create));
router.get('/', asyncHandler(keysController.list));
router.post('/:id/revoke', asyncHandler(keysController.revoke));
router.post('/:id/rotate', asyncHandler(keysController.rotate));

module.exports = router;

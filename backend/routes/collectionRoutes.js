const express = require('express');
const router = express.Router();
const {
  getCollections,
  createCollection,
  updateCollection,
  deleteCollection,
  addCollectionItem,
  removeCollectionItem,
  getCollectionById,
} = require('../controllers/collectionController');

router.get('/', getCollections);
router.post('/', createCollection);
router.get('/:id', getCollectionById);
router.put('/:id', updateCollection);
router.delete('/:id', deleteCollection);
router.post('/:id/items', addCollectionItem);
router.delete('/:id/items', removeCollectionItem);

module.exports = router;

const express = require('express');
const Book = require('../models/Book');
const BookIssue = require('../models/BookIssue');
const { protect, authorizeModule } = require('../middleware/auth');
const logAudit = require('../utils/auditLogger');
const { isManagementRole, getStudentForUser, getParentForUser, getTeacherForUser } = require('../utils/roleScope');

const router = express.Router();
router.use(protect);

router.get('/books', authorizeModule('library', 'view'), async (req, res) => {
  try {
    const { category, search } = req.query;
    const filter = {};
    if (category) filter.category = category;
    if (search) {
      filter.$or = [
        { title: new RegExp(search, 'i') },
        { author: new RegExp(search, 'i') },
        { isbn: new RegExp(search, 'i') },
        { bookCode: new RegExp(search, 'i') },
      ];
    }
    const books = await Book.find(filter).sort({ createdAt: -1 });
    res.json(books);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/books', authorizeModule('library', 'create'), async (req, res) => {
  try {
    const payload = { ...req.body };
    if (payload.availableCopies === undefined) payload.availableCopies = payload.totalCopies || 1;
    const book = await Book.create(payload);
    await logAudit(req, {
      action: 'CREATE',
      module: 'library',
      targetId: book._id,
      summary: `Added book ${book.title} (${book.bookCode})`,
    });
    res.status(201).json(book);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/books/:id', authorizeModule('library', 'edit'), async (req, res) => {
  try {
    const book = await Book.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after' });
    res.json(book);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/books/:id', authorizeModule('library', 'delete'), async (req, res) => {
  try {
    await Book.findByIdAndDelete(req.params.id);
    res.json({ message: 'Book deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- Book Issues ---
router.get('/issues', authorizeModule('library', 'view'), async (req, res) => {
  try {
    const filter = {};
    if (!isManagementRole(req.user.role) && req.user.role !== 'Librarian') {
      if (req.user.role === 'Student') {
        const st = await getStudentForUser(req.user);
        if (!st) return res.json([]);
        filter.borrowerId = st._id;
      } else if (req.user.role === 'Parent') {
        const p = await getParentForUser(req.user);
        const childIds = p?.childrenIds || [];
        if (childIds.length === 0) return res.json([]);
        filter.borrowerId = { $in: childIds };
      } else if (req.user.role === 'Teacher') {
        const t = await getTeacherForUser(req.user);
        if (!t) return res.json([]);
        filter.borrowerId = t._id;
      }
    }
    const issues = await BookIssue.find(filter)
      .populate('bookId', 'title bookCode isbn author')
      .sort({ createdAt: -1 });
    res.json(issues);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/issues', authorizeModule('library', 'create'), async (req, res) => {
  try {
    const book = await Book.findById(req.body.bookId);
    if (!book || book.availableCopies < 1) {
      return res.status(400).json({ message: 'Book is not available' });
    }
    book.availableCopies -= 1;
    await book.save();
    const issue = await BookIssue.create(req.body);
    await logAudit(req, {
      action: 'CREATE',
      module: 'library',
      targetId: issue._id,
      summary: `Issued "${book.title}" to ${issue.borrowerName}`,
    });
    res.status(201).json(issue);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/issues/:id/return', authorizeModule('library', 'edit'), async (req, res) => {
  try {
    const issue = await BookIssue.findById(req.params.id);
    if (!issue) return res.status(404).json({ message: 'Issue record not found' });

    const status = req.body.status || 'Returned';
    if (issue.status === 'Issued' || issue.status === 'Overdue') {
      if (status === 'Returned') {
        await Book.findByIdAndUpdate(issue.bookId, { $inc: { availableCopies: 1 } });
      }
    }
    issue.status = status;
    issue.returnDate = new Date();
    issue.fineAmount = Number(req.body.fineAmount || 0);
    issue.finePaid = Boolean(req.body.finePaid);
    await issue.save();
    res.json(issue);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;

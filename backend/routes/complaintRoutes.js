const express = require("express");
const Complaint = require("../models/Complaint");
const { protect, adminOnly } = require("../middleware/auth");

const fs = require("fs");
const path = require("path");
const upload = require("../middleware/upload");

const router = express.Router();

// 1. Submit a Complaint (Student) with optional image
router.post('/', protect, upload.single('image'), async (req, res) => {
  try {
    const { type, description } = req.body;

    // Find the latest complaint to safely generate the next unique ID
    const lastComplaint = await Complaint.findOne().sort({ createdAt: -1 });
    let nextNumber = 1;
    if (lastComplaint && lastComplaint.complaintId) {
      const lastNum = parseInt(lastComplaint.complaintId.replace('CMP', ''), 10);
      if (!isNaN(lastNum)) {
        nextNumber = lastNum + 1;
      }
    }

    const complaintId = `CMP${String(nextNumber).padStart(3, '0')}`;
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : '';

    const complaint = await Complaint.create({
      complaintId,
      student: req.user.id,
      type,
      description,
      imageUrl
    });

    res.status(201).json(complaint);
  } catch (err) {
    // Clean up uploaded image if database save fails
    if (req.file) {
      deleteImageFile(`/uploads/${req.file.filename}`);
    }
    res.status(500).json({ message: err.message });
  }
});


// 2. Get Logged-in Student's Complaints + Stats
router.get("/my", protect, async (req, res) => {
  try {
    const complaints = await Complaint.find({ student: req.user.id }).sort({
      createdAt: -1,
    });

    const stats = {
      total: complaints.length,
      pending: complaints.filter((c) => c.status === "Pending").length,
      inProgress: complaints.filter((c) => c.status === "In Progress").length,
      resolved: complaints.filter((c) => c.status === "Resolved").length,
    };

    res.json({ stats, complaints });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 3. Track Complaint by ID (e.g., CMP001)
router.get("/track/:complaintId", protect, async (req, res) => {
  try {
    const complaint = await Complaint.findOne({
      complaintId: req.params.complaintId.toUpperCase(),
    }).populate("student", "name email");

    if (!complaint) {
      return res.status(404).json({ message: "Complaint ID not found" });
    }

    res.json(complaint);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 4. Admin: Get All Complaints + Overall Stats
router.get("/admin/all", protect, adminOnly, async (req, res) => {
  try {
    const complaints = await Complaint.find()
      .populate("student", "name email")
      .sort({ createdAt: -1 });

    const stats = {
      total: complaints.length,
      pending: complaints.filter((c) => c.status === "Pending").length,
      inProgress: complaints.filter((c) => c.status === "In Progress").length,
      resolved: complaints.filter((c) => c.status === "Resolved").length,
    };

    res.json({ stats, complaints });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 5. Admin: Update Complaint Status & Remark
router.patch("/admin/:id/status", protect, adminOnly, async (req, res) => {
  try {
    const { status, adminRemark } = req.body;
    const updateData = { status };
    if (adminRemark !== undefined) {
      updateData.adminRemark = adminRemark;
    }

    const complaint = await Complaint.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true },
    );

    if (!complaint) {
      return res.status(404).json({ message: "Complaint not found" });
    }

    res.json(complaint);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 6. Student: Edit a Pending Complaint
router.put("/:id", protect, async (req, res) => {
  try {
    const { type, description } = req.body;
    const complaint = await Complaint.findById(req.params.id);

    if (!complaint) {
      return res.status(404).json({ message: "Complaint not found" });
    }
    if (complaint.student.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "Not authorized to edit this complaint" });
    }
    if (complaint.status !== "Pending") {
      return res
        .status(400)
        .json({ message: "Only Pending complaints can be edited" });
    }

    complaint.type = type || complaint.type;
    complaint.description = description || complaint.description;
    await complaint.save();

    res.json(complaint);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 7. Student: Delete a Pending Complaint
router.delete("/:id", protect, async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id);

    if (!complaint) {
      return res.status(404).json({ message: "Complaint not found" });
    }
    if (complaint.student.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "Not authorized to delete this complaint" });
    }
    if (complaint.status !== "Pending") {
      return res
        .status(400)
        .json({ message: "Only Pending complaints can be deleted" });
    }
    deleteImageFile(complaint.imageUrl);
    await complaint.deleteOne();
    res.json({ message: "Complaint deleted successfully" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin: Bulk Delete Resolved Complaints
router.delete("/admin/bulk-delete", protect, adminOnly, async (req, res) => {
  try {
    const { ids } = req.body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return res
        .status(400)
        .json({ message: "No complaints selected for deletion" });
    }

    const toDelete = await Complaint.find({
      _id: { $in: ids },
      status: "Resolved",
    });
    toDelete.forEach((c) => deleteImageFile(c.imageUrl));

    const result = await Complaint.deleteMany({
      _id: { $in: ids },
      status: "Resolved",
    });

    res.json({
      message: `${result.deletedCount} resolved complaint(s) deleted successfully`,
      deletedCount: result.deletedCount,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Helper to delete an uploaded image file from disk
const deleteImageFile = (imageUrl) => {
  if (!imageUrl) return;
  const filePath = path.join(__dirname, "..", imageUrl);
  fs.unlink(filePath, (err) => {
    if (err && err.code !== "ENOENT")
      console.error("Failed to delete image:", err.message);
  });
};

module.exports = router;

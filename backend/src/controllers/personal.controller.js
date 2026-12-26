const PersonalEntry = require("../models/PersonalEntry");

const parsePositiveAmount = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }
  return parseFloat(amount.toFixed(2));
};

const EXPENSE_CATEGORIES_ACTIVE = [
  "food",
  "groceries",
  "transport",
  "fuel",
  "rent",
  "utilities",
  "household",
  "home_repair",
  "shopping",
  "subscriptions",
  "travel",
  "entertainment",
  "gym_fitness",
  "health",
  "personal_care",
  "education",
  "girlfriend",
  "boyfriend",
  "brother",
  "sister",
  "parents",
  "friends",
  "kids_family",
  "pets",
  "gifts",
  "insurance",
  "emi_loans",
  "taxes_fees",
  "investment",
  "charity",
  "other",
];

const EXPENSE_CATEGORIES_LEGACY = [
  "cafe_snacks",
  "taxi_cabs",
  "parking_tolls",
  "clothing",
  "electronics",
  "partying",
  "hobbies",
  "work",
];

const EXPENSE_CATEGORIES = [
  ...EXPENSE_CATEGORIES_ACTIVE,
  ...EXPENSE_CATEGORIES_LEGACY,
];

const INCOME_CATEGORIES = [
  "salary",
  "freelance",
  "business",
  "bonus",
  "investment_return",
  "interest",
  "rental_income",
  "cashback",
  "reimbursement",
  "gift",
  "refund",
  "other",
];

const parseMonth = (monthStr) => {
  const [year, month] = monthStr.split("-").map(Number);
  if (!year || !month || month < 1 || month > 12) {
    return null;
  }
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0, 23, 59, 59, 999);
  return { start, end };
};

const parseDate = (dateStr) => {
  if (typeof dateStr === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [year, month, day] = dateStr.split("-").map(Number);
    const start = new Date(year, month - 1, day, 0, 0, 0, 0);
    const end = new Date(year, month - 1, day, 23, 59, 59, 999);
    return { start, end };
  }

  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return { start: date, end };
};

const toLocalDateKey = (dateValue) => {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return null;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const parseEntryDate = (dateStr) => {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return null;

  // Date-only strings (legacy) default to noon; ISO datetimes keep their time.
  if (typeof dateStr === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    parsed.setHours(12, 0, 0, 0);
  }

  return parsed;
};

const getCategories = (req, res) => {
  res.json({
    expense: EXPENSE_CATEGORIES_ACTIVE,
    income: INCOME_CATEGORIES,
  });
};

const createEntry = async (req, res) => {
  try {
    const { type, amount, date, category, message } = req.body;

    if (!type || !["income", "expense"].includes(type)) {
      return res.status(400).json({ message: "Invalid entry type" });
    }

    if (!amount || Number(amount) <= 0) {
      return res.status(400).json({ message: "Amount must be greater than 0" });
    }

    const parsedAmount = parsePositiveAmount(amount);
    if (parsedAmount === null) {
      return res.status(400).json({ message: "Amount must be greater than 0" });
    }

    if (!date) {
      return res.status(400).json({ message: "Date is required" });
    }

    const parsedDate = parseEntryDate(date);
    if (!parsedDate) {
      return res.status(400).json({ message: "Invalid date" });
    }

    const allowed =
      type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!category || !allowed.includes(category)) {
      return res.status(400).json({ message: "Invalid category" });
    }

    const entry = await PersonalEntry.create({
      userId: req.user._id,
      type,
      amount: parsedAmount,
      date: parsedDate,
      category,
      message: message || "",
    });

    res.status(201).json(entry);
  } catch (err) {
    console.error("Create personal entry error:", err);
    res.status(500).json({ message: "Failed to create entry" });
  }
};

const getEntries = async (req, res) => {
  try {
    const { month } = req.query;
    if (!month) {
      return res.status(400).json({ message: "month query param required (YYYY-MM)" });
    }

    const range = parseMonth(month);
    if (!range) {
      return res.status(400).json({ message: "Invalid month format" });
    }

    const entries = await PersonalEntry.find({
      userId: req.user._id,
      date: { $gte: range.start, $lte: range.end },
    }).sort({ date: -1, createdAt: -1 });

    res.json(entries);
  } catch (err) {
    console.error("Get personal entries error:", err);
    res.status(500).json({ message: "Failed to fetch entries" });
  }
};

const updateEntry = async (req, res) => {
  try {
    const entry = await PersonalEntry.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!entry) {
      return res.status(404).json({ message: "Entry not found" });
    }

    const { type, amount, date, category, message } = req.body;

    if (type !== undefined) {
      if (!["income", "expense"].includes(type)) {
        return res.status(400).json({ message: "Invalid entry type" });
      }
      entry.type = type;
      const allowed =
        entry.type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
      if (!allowed.includes(entry.category)) {
        entry.category = "other";
      }
    }

    if (amount !== undefined) {
      const parsedAmount = parsePositiveAmount(amount);
      if (parsedAmount === null) {
        return res.status(400).json({ message: "Amount must be greater than 0" });
      }
      entry.amount = parsedAmount;
    }

    if (date !== undefined) {
      const parsedDate = parseEntryDate(date);
      if (!parsedDate) {
        return res.status(400).json({ message: "Invalid date" });
      }
      entry.date = parsedDate;
    }

    if (category !== undefined) {
      const allowed =
        entry.type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
      if (!allowed.includes(category)) {
        return res.status(400).json({ message: "Invalid category" });
      }
      entry.category = category;
    }

    if (message !== undefined) {
      entry.message = message;
    }

    await entry.save();
    res.json(entry);
  } catch (err) {
    console.error("Update personal entry error:", err);
    res.status(500).json({ message: "Failed to update entry" });
  }
};

const deleteEntry = async (req, res) => {
  try {
    const entry = await PersonalEntry.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!entry) {
      return res.status(404).json({ message: "Entry not found" });
    }

    res.json({ message: "Entry deleted" });
  } catch (err) {
    console.error("Delete personal entry error:", err);
    res.status(500).json({ message: "Failed to delete entry" });
  }
};

const getMonthlySummary = async (req, res) => {
  try {
    const { month } = req.query;
    if (!month) {
      return res.status(400).json({ message: "month query param required (YYYY-MM)" });
    }

    const range = parseMonth(month);
    if (!range) {
      return res.status(400).json({ message: "Invalid month format" });
    }

    const match = {
      userId: req.user._id,
      date: { $gte: range.start, $lte: range.end },
    };

    const [totals, byCategory] = await Promise.all([
      PersonalEntry.aggregate([
        { $match: match },
        {
          $group: {
            _id: "$type",
            total: { $sum: "$amount" },
          },
        },
      ]),
      PersonalEntry.aggregate([
        { $match: { ...match, type: "expense" } },
        {
          $group: {
            _id: "$category",
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
        { $sort: { total: -1 } },
      ]),
    ]);

    let totalIncome = 0;
    let totalExpenses = 0;
    totals.forEach((t) => {
      if (t._id === "income") totalIncome = t.total;
      if (t._id === "expense") totalExpenses = t.total;
    });

    res.json({
      month,
      totalIncome,
      totalExpenses,
      balance: totalIncome - totalExpenses,
      byCategory,
    });
  } catch (err) {
    console.error("Monthly summary error:", err);
    res.status(500).json({ message: "Failed to fetch monthly summary" });
  }
};

const getDailySummary = async (req, res) => {
  try {
    const { month } = req.query;
    if (!month) {
      return res.status(400).json({ message: "month query param required (YYYY-MM)" });
    }

    const range = parseMonth(month);
    if (!range) {
      return res.status(400).json({ message: "Invalid month format" });
    }

    const entries = await PersonalEntry.find({
      userId: req.user._id,
      date: { $gte: range.start, $lte: range.end },
    }).select("type amount date");

    const dayMap = {};

    entries.forEach((entry) => {
      const dateKey = toLocalDateKey(entry.date);
      if (!dateKey) return;

      if (!dayMap[dateKey]) {
        dayMap[dateKey] = {
          _id: dateKey,
          income: 0,
          expenses: 0,
          entryCount: 0,
          net: 0,
        };
      }

      dayMap[dateKey].entryCount += 1;
      if (entry.type === "income") {
        dayMap[dateKey].income += entry.amount;
      } else {
        dayMap[dateKey].expenses += entry.amount;
      }
      dayMap[dateKey].net = dayMap[dateKey].income - dayMap[dateKey].expenses;
    });

    const days = Object.values(dayMap).sort((a, b) => a._id.localeCompare(b._id));

    res.json(days);
  } catch (err) {
    console.error("Daily summary error:", err);
    res.status(500).json({ message: "Failed to fetch daily summary" });
  }
};

const PERIOD_PRESETS = new Set(["month", "quarter", "half", "year"]);

const shiftAnchorMonth = (anchor, deltaMonths) => {
  const [year, month] = anchor.split("-").map(Number);
  const date = new Date(year, month - 1 + deltaMonths, 1);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
};

const getPeriodBounds = (preset, anchor) => {
  const [year, month] = anchor.split("-").map(Number);
  if (!year || !month || month < 1 || month > 12) return null;

  const monthRange = (y, m) => parseMonth(`${y}-${String(m).padStart(2, "0")}`);

  if (preset === "month") {
    const current = monthRange(year, month);
    if (!current) return null;
    const prevAnchor = shiftAnchorMonth(anchor, -1);
    const [py, pm] = prevAnchor.split("-").map(Number);
    const previousRange = monthRange(py, pm);
    return {
      start: current.start,
      end: current.end,
      labelKey: anchor,
      previous: previousRange,
    };
  }

  if (preset === "quarter") {
    const qStartMonth = Math.floor((month - 1) / 3) * 3 + 1;
    const qEndMonth = qStartMonth + 2;
    const start = new Date(year, qStartMonth - 1, 1);
    const end = new Date(year, qEndMonth, 0, 23, 59, 59, 999);
    const qNum = Math.ceil(month / 3);
    const prevQStartMonth = qStartMonth - 3;
    const prevYear = prevQStartMonth < 1 ? year - 1 : year;
    const normalizedStart = prevQStartMonth < 1 ? prevQStartMonth + 12 : prevQStartMonth;
    const prevStart = new Date(prevYear, normalizedStart - 1, 1);
    const prevEnd = new Date(prevYear, normalizedStart + 2, 0, 23, 59, 59, 999);
    return {
      start,
      end,
      labelKey: `${year}-Q${qNum}`,
      previous: { start: prevStart, end: prevEnd },
    };
  }

  if (preset === "half") {
    const isH1 = month <= 6;
    const start = isH1 ? new Date(year, 0, 1) : new Date(year, 6, 1);
    const end = isH1
      ? new Date(year, 6, 0, 23, 59, 59, 999)
      : new Date(year, 12, 0, 23, 59, 59, 999);
    const previous = isH1
      ? { start: new Date(year - 1, 6, 1), end: new Date(year - 1, 12, 0, 23, 59, 59, 999) }
      : { start: new Date(year, 0, 1), end: new Date(year, 6, 0, 23, 59, 59, 999) };
    return {
      start,
      end,
      labelKey: isH1 ? `${year}-H1` : `${year}-H2`,
      previous,
    };
  }

  if (preset === "year") {
    const start = new Date(year, 0, 1);
    const end = new Date(year, 12, 0, 23, 59, 59, 999);
    const previous = {
      start: new Date(year - 1, 0, 1),
      end: new Date(year - 1, 12, 0, 23, 59, 59, 999),
    };
    return {
      start,
      end,
      labelKey: String(year),
      previous,
    };
  }

  return null;
};

const aggregatePeriod = async (userId, start, end) => {
  const match = {
    userId,
    date: { $gte: start, $lte: end },
  };

  const [totals, expenseByCategory, incomeByCategory, monthlyAgg, entries] = await Promise.all([
    PersonalEntry.aggregate([
      { $match: match },
      { $group: { _id: "$type", total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
    PersonalEntry.aggregate([
      { $match: { ...match, type: "expense" } },
      {
        $group: {
          _id: "$category",
          total: { $sum: "$amount" },
          count: { $sum: 1 },
        },
      },
      { $sort: { total: -1 } },
    ]),
    PersonalEntry.aggregate([
      { $match: { ...match, type: "income" } },
      {
        $group: {
          _id: "$category",
          total: { $sum: "$amount" },
          count: { $sum: 1 },
        },
      },
      { $sort: { total: -1 } },
    ]),
    PersonalEntry.aggregate([
      { $match: match },
      {
        $project: {
          type: 1,
          amount: 1,
          month: { $dateToString: { format: "%Y-%m", date: "$date" } },
        },
      },
      {
        $group: {
          _id: { month: "$month", type: "$type" },
          total: { $sum: "$amount" },
        },
      },
      { $sort: { "_id.month": 1 } },
    ]),
    PersonalEntry.find(match)
      .select("type amount date category message")
      .sort({ date: -1 })
      .lean(),
  ]);

  let totalIncome = 0;
  let totalExpenses = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  totals.forEach((t) => {
    if (t._id === "income") {
      totalIncome = t.total;
      incomeCount = t.count;
    }
    if (t._id === "expense") {
      totalExpenses = t.total;
      expenseCount = t.count;
    }
  });

  const bucketMap = {};
  monthlyAgg.forEach((row) => {
    const key = row._id.month;
    if (!bucketMap[key]) {
      bucketMap[key] = { month: key, income: 0, expenses: 0, balance: 0 };
    }
    if (row._id.type === "income") bucketMap[key].income = row.total;
    if (row._id.type === "expense") bucketMap[key].expenses = row.total;
  });
  const monthlyBuckets = Object.values(bucketMap)
    .map((b) => ({
      ...b,
      balance: b.income - b.expenses,
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  return {
    totalIncome,
    totalExpenses,
    balance: totalIncome - totalExpenses,
    incomeCount,
    expenseCount,
    byCategory: expenseByCategory,
    byIncomeCategory: incomeByCategory,
    monthlyBuckets,
    entries,
  };
};

const getPeriodInsights = async (req, res) => {
  try {
    const preset = (req.query.preset || "month").toLowerCase();
    const anchor = req.query.anchor || (() => {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, "0");
      return `${y}-${m}`;
    })();

    if (!PERIOD_PRESETS.has(preset)) {
      return res.status(400).json({ message: "Invalid preset (month, quarter, half, year)" });
    }
    if (!/^\d{4}-\d{2}$/.test(anchor)) {
      return res.status(400).json({ message: "anchor must be YYYY-MM" });
    }

    const bounds = getPeriodBounds(preset, anchor);
    if (!bounds) {
      return res.status(400).json({ message: "Invalid period" });
    }

    const [current, previous] = await Promise.all([
      aggregatePeriod(req.user._id, bounds.start, bounds.end),
      aggregatePeriod(req.user._id, bounds.previous.start, bounds.previous.end),
    ]);

    res.json({
      preset,
      anchor,
      labelKey: bounds.labelKey,
      periodStart: bounds.start.toISOString(),
      periodEnd: bounds.end.toISOString(),
      ...current,
      previousPeriod: {
        totalIncome: previous.totalIncome,
        totalExpenses: previous.totalExpenses,
        balance: previous.balance,
        expenseCount: previous.expenseCount,
        incomeCount: previous.incomeCount,
      },
    });
  } catch (err) {
    console.error("Period insights error:", err);
    res.status(500).json({ message: "Failed to fetch period insights" });
  }
};

const exportEntriesCsv = async (req, res) => {
  try {
    const { month } = req.query;
    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ message: "month query required (YYYY-MM)" });
    }

    const range = parseMonth(month);
    if (!range) {
      return res.status(400).json({ message: "Invalid month format" });
    }

    const entries = await PersonalEntry.find({
      userId: req.user._id,
      date: { $gte: range.start, $lte: range.end },
    })
      .sort({ date: -1 })
      .lean();

    const esc = (v) => {
      const s = String(v ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const lines = [
      ["date", "type", "category", "amount", "message"].map(esc).join(","),
      ...entries.map((e) => {
        const d = new Date(e.date);
        const dateKey = toLocalDateKey(d);
        return [dateKey, e.type, e.category, e.amount.toFixed(2), e.message || ""]
          .map(esc)
          .join(",");
      }),
    ];

    const csv = lines.join("\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="fintrack-${month}.csv"`);
    res.send(csv);
  } catch (err) {
    console.error("Export entries error:", err);
    res.status(500).json({ message: "Failed to export entries" });
  }
};

const getDayDetail = async (req, res) => {
  try {
    const { date } = req.query;
    if (!date) {
      return res.status(400).json({ message: "date query param required (YYYY-MM-DD)" });
    }

    const range = parseDate(date);
    if (!range) {
      return res.status(400).json({ message: "Invalid date format" });
    }

    const entries = await PersonalEntry.find({
      userId: req.user._id,
      date: { $gte: range.start, $lte: range.end },
    }).sort({ createdAt: -1 });

    let totalIncome = 0;
    let totalExpenses = 0;
    const byCategory = {};

    entries.forEach((e) => {
      if (e.type === "income") {
        totalIncome += e.amount;
      } else {
        totalExpenses += e.amount;
        if (!byCategory[e.category]) {
          byCategory[e.category] = { total: 0, count: 0, entries: [] };
        }
        byCategory[e.category].total += e.amount;
        byCategory[e.category].count += 1;
        byCategory[e.category].entries.push(e);
      }
    });

    res.json({
      date,
      totalIncome,
      totalExpenses,
      net: totalIncome - totalExpenses,
      entries,
      byCategory,
    });
  } catch (err) {
    console.error("Day detail error:", err);
    res.status(500).json({ message: "Failed to fetch day detail" });
  }
};

module.exports = {
  getCategories,
  createEntry,
  getEntries,
  updateEntry,
  deleteEntry,
  getMonthlySummary,
  getDailySummary,
  getDayDetail,
  getPeriodInsights,
  exportEntriesCsv,
};

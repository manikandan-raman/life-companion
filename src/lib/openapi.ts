const errorResponses = {
  "400": {
    description: "Invalid request parameters or payload",
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ErrorResponse" },
      },
    },
  },
  "401": {
    description: "Unauthorized — missing or invalid Bearer token",
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ErrorResponse" },
      },
    },
  },
  "404": {
    description: "Resource not found",
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ErrorResponse" },
      },
    },
  },
  "500": {
    description: "Server error",
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ErrorResponse" },
      },
    },
  },
};

function okJson(
  description: string,
  schema: Record<string, unknown> = { type: "object", additionalProperties: true }
) {
  return {
    "200": {
      description,
      content: {
        "application/json": { schema },
      },
    },
    ...errorResponses,
  };
}

export function buildOpenApiSpec(serverUrl: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "MK Digi Personal Finance API",
      version: "1.0.0",
      description: [
        "Scoped personal finance API for Meta Muse Custom Connector.",
        "",
        "Agent guidelines:",
        "- All monetary values are in INR (₹) with up to 2 decimal places.",
        "- Use ISO date format `YYYY-MM-DD` for date query params and request fields.",
        "- Before creating a transaction, fetch `/api/categories`, `/api/sub-categories`, and `/api/accounts` to resolve valid UUIDs.",
        "- When logging or updating records on the user's behalf, include a short note such as `Logged via Meta Muse` in `notes` for easy auditing.",
        "- Confirm with the user before calling any `DELETE` endpoint.",
        "- Auth routes, cron endpoints, Telegram webhooks, and PDF report downloads are intentionally excluded from this connector spec.",
      ].join("\n"),
    },
    servers: [
      {
        url: serverUrl,
        description: "MK Digi deployment",
      },
    ],
    security: [{ bearerAuth: [] }],
    tags: [
      { name: "Transactions", description: "Create, search, group, update, and delete transactions" },
      { name: "Reference Data", description: "Accounts, categories, and sub-categories" },
      { name: "Analytics", description: "Period summaries and spending breakdowns" },
      { name: "Budgets", description: "Monthly budget items and 50/30/20 goals" },
      { name: "Bills", description: "Recurring bills and monthly payments" },
      { name: "Net Worth", description: "Net worth snapshots, assets, and liabilities" },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "API Bearer token configured via MUSE_API_TOKEN",
        },
      },
      schemas: {
        ErrorResponse: {
          type: "object",
          properties: {
            error: { type: "string" },
            details: { type: "array", items: { type: "object" } },
          },
          required: ["error"],
        },
        TransactionType: {
          type: "string",
          enum: ["income", "needs", "wants", "savings", "investments"],
        },
        ExpenseTransactionType: {
          type: "string",
          enum: ["needs", "wants", "savings", "investments"],
        },
        TransactionInput: {
          type: "object",
          required: ["type", "amount", "categoryId", "transactionDate"],
          properties: {
            type: { $ref: "#/components/schemas/TransactionType" },
            amount: { type: "number", exclusiveMinimum: 0, multipleOf: 0.01 },
            description: { type: ["string", "null"], maxLength: 255 },
            notes: { type: ["string", "null"], maxLength: 1000 },
            categoryId: { type: "string", format: "uuid" },
            subCategoryId: { type: ["string", "null"], format: "uuid" },
            accountId: { type: ["string", "null"], format: "uuid" },
            transactionDate: { type: "string", format: "date", example: "2026-12-31" },
            tagIds: {
              type: "array",
              items: { type: "string", format: "uuid" },
              default: [],
            },
          },
        },
        TransactionPatch: {
          type: "object",
          properties: {
            type: { $ref: "#/components/schemas/TransactionType" },
            amount: { type: "number", exclusiveMinimum: 0, multipleOf: 0.01 },
            description: { type: ["string", "null"], maxLength: 255 },
            notes: { type: ["string", "null"], maxLength: 1000 },
            categoryId: { type: "string", format: "uuid" },
            subCategoryId: { type: ["string", "null"], format: "uuid" },
            accountId: { type: ["string", "null"], format: "uuid" },
            transactionDate: { type: "string", format: "date" },
            tagIds: {
              type: "array",
              items: { type: "string", format: "uuid" },
            },
          },
        },
        AccountInput: {
          type: "object",
          required: ["name", "type"],
          properties: {
            name: { type: "string", minLength: 1, maxLength: 100 },
            type: { type: "string", enum: ["bank", "cash", "credit_card"] },
            balance: { type: "number", multipleOf: 0.01, default: 0 },
            color: { type: "string", pattern: "^#[0-9A-Fa-f]{6}$", default: "#3b82f6" },
            icon: { type: "string", maxLength: 50, default: "wallet" },
            isDefault: { type: "boolean", default: false },
          },
        },
        CategoryInput: {
          type: "object",
          required: ["name"],
          properties: {
            name: { type: "string", minLength: 1, maxLength: 100 },
            icon: { type: "string", maxLength: 50, default: "circle" },
          },
        },
        SubCategoryInput: {
          type: "object",
          required: ["categoryId", "name"],
          properties: {
            categoryId: { type: "string", format: "uuid" },
            name: { type: "string", minLength: 1, maxLength: 100 },
            icon: { type: "string", maxLength: 50, default: "circle" },
          },
        },
        BudgetItemInput: {
          type: "object",
          required: ["itemType", "name", "amount"],
          properties: {
            month: { type: "integer", minimum: 1, maximum: 12 },
            year: { type: "integer", minimum: 2000, maximum: 2100 },
            itemType: { type: "string", enum: ["limit", "payment"] },
            categoryId: { type: ["string", "null"], format: "uuid" },
            name: { type: "string", minLength: 1, maxLength: 100 },
            amount: { type: "number", exclusiveMinimum: 0, multipleOf: 0.01 },
            dueDay: { type: ["integer", "null"], minimum: 1, maximum: 31 },
            isRecurring: { type: "boolean" },
            accountId: { type: ["string", "null"], format: "uuid" },
            notes: { type: ["string", "null"], maxLength: 1000 },
          },
        },
        BudgetItemPaymentInput: {
          type: "object",
          required: ["type", "paidDate", "paidAmount", "accountId"],
          properties: {
            type: { $ref: "#/components/schemas/ExpenseTransactionType" },
            paidDate: { type: "string", format: "date" },
            paidAmount: { type: "number", exclusiveMinimum: 0, multipleOf: 0.01 },
            accountId: { type: "string", format: "uuid" },
          },
        },
        BudgetGoalInput: {
          type: "object",
          required: ["month", "year"],
          description: "needsPercentage + wantsPercentage + savingsPercentage must equal 100.",
          properties: {
            month: { type: "integer", minimum: 1, maximum: 12 },
            year: { type: "integer", minimum: 2020, maximum: 2100 },
            needsPercentage: { type: "number", minimum: 0, maximum: 100, default: 50 },
            wantsPercentage: { type: "number", minimum: 0, maximum: 100, default: 30 },
            savingsPercentage: { type: "number", minimum: 0, maximum: 100, default: 20 },
          },
        },
        BillInput: {
          type: "object",
          required: ["name", "amount", "dueDay"],
          properties: {
            name: { type: "string", minLength: 1, maxLength: 100 },
            amount: { type: "number", exclusiveMinimum: 0, multipleOf: 0.01 },
            categoryId: { type: ["string", "null"], format: "uuid" },
            subCategoryId: { type: ["string", "null"], format: "uuid" },
            accountId: { type: ["string", "null"], format: "uuid" },
            dueDay: { type: "integer", minimum: 1, maximum: 31 },
            notes: { type: ["string", "null"], maxLength: 1000 },
            isActive: { type: "boolean" },
          },
        },
        BillPaymentInput: {
          type: "object",
          required: ["type", "paidDate", "paidAmount", "accountId"],
          properties: {
            type: { $ref: "#/components/schemas/ExpenseTransactionType" },
            paidDate: { type: "string", format: "date" },
            paidAmount: { type: "number", exclusiveMinimum: 0, multipleOf: 0.01 },
            accountId: { type: "string", format: "uuid" },
          },
        },
        AssetInput: {
          type: "object",
          required: ["name", "type", "subtype", "currentValue"],
          properties: {
            name: { type: "string", minLength: 1, maxLength: 100 },
            type: { type: "string", enum: ["investment", "fixed_deposit", "retirement"] },
            subtype: {
              type: "string",
              enum: ["mutual_fund", "stock", "etf", "fd", "rd", "epf", "ppf", "nps", "other"],
            },
            currentValue: { type: "number", minimum: 0, multipleOf: 0.01 },
            purchaseValue: { type: "number", minimum: 0, multipleOf: 0.01, default: 0 },
            purchaseDate: { type: ["string", "null"], format: "date" },
            maturityDate: { type: ["string", "null"], format: "date" },
            interestRate: { type: ["number", "null"], minimum: 0, maximum: 100 },
            notes: { type: ["string", "null"], maxLength: 1000 },
            color: { type: "string", pattern: "^#[0-9A-Fa-f]{6}$", default: "#5cb78a" },
          },
        },
        AssetValuationInput: {
          type: "object",
          required: ["value", "valuationDate"],
          properties: {
            value: { type: "number", minimum: 0, multipleOf: 0.01 },
            valuationDate: { type: "string", format: "date" },
            notes: { type: ["string", "null"], maxLength: 1000 },
          },
        },
        LiabilityInput: {
          type: "object",
          required: ["name", "type", "principalAmount", "outstandingBalance", "interestRate", "startDate"],
          properties: {
            name: { type: "string", minLength: 1, maxLength: 100 },
            type: { type: "string", enum: ["home_loan", "personal_loan", "other"] },
            principalAmount: { type: "number", exclusiveMinimum: 0, multipleOf: 0.01 },
            outstandingBalance: { type: "number", minimum: 0, multipleOf: 0.01 },
            interestRate: { type: "number", minimum: 0, maximum: 100 },
            emiAmount: { type: ["number", "null"], exclusiveMinimum: 0, multipleOf: 0.01 },
            startDate: { type: "string", format: "date" },
            endDate: { type: ["string", "null"], format: "date" },
            notes: { type: ["string", "null"], maxLength: 1000 },
            color: { type: "string", pattern: "^#[0-9A-Fa-f]{6}$", default: "#ef4444" },
          },
        },
        LiabilityPaymentInput: {
          type: "object",
          required: ["amount", "paymentDate"],
          properties: {
            amount: { type: "number", exclusiveMinimum: 0, multipleOf: 0.01 },
            principalPaid: { type: ["number", "null"], minimum: 0, multipleOf: 0.01 },
            interestPaid: { type: ["number", "null"], minimum: 0, multipleOf: 0.01 },
            paymentDate: { type: "string", format: "date" },
            notes: { type: ["string", "null"], maxLength: 1000 },
          },
        },
      },
    },
    paths: {
      "/api/transactions": {
        get: {
          tags: ["Transactions"],
          operationId: "listTransactions",
          summary: "List transactions with filters and pagination",
          parameters: [
            { name: "startDate", in: "query", schema: { type: "string", format: "date" } },
            { name: "endDate", in: "query", schema: { type: "string", format: "date" } },
            { name: "categoryId", in: "query", schema: { type: "string", format: "uuid" } },
            { name: "subCategoryId", in: "query", schema: { type: "string", format: "uuid" } },
            { name: "type", in: "query", schema: { $ref: "#/components/schemas/TransactionType" } },
            { name: "accountId", in: "query", schema: { type: "string", format: "uuid" } },
            { name: "search", in: "query", schema: { type: "string" } },
            {
              name: "sortBy",
              in: "query",
              schema: { type: "string", enum: ["transactionDate", "amount", "createdAt"], default: "transactionDate" },
            },
            {
              name: "sortOrder",
              in: "query",
              schema: { type: "string", enum: ["asc", "desc"], default: "desc" },
            },
            { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
            { name: "pageSize", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
          ],
          responses: okJson("Paginated list of transactions"),
        },
        post: {
          tags: ["Transactions"],
          operationId: "createTransaction",
          summary: "Create a new transaction",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/TransactionInput" },
              },
            },
          },
          responses: okJson("Created transaction"),
        },
      },
      "/api/transactions/grouped": {
        get: {
          tags: ["Transactions"],
          operationId: "listTransactionsGrouped",
          summary: "List transactions grouped by date within a date range",
          parameters: [
            { name: "startDate", in: "query", required: true, schema: { type: "string", format: "date" } },
            { name: "endDate", in: "query", required: true, schema: { type: "string", format: "date" } },
            { name: "categoryId", in: "query", schema: { type: "string", format: "uuid" } },
            { name: "subCategoryId", in: "query", schema: { type: "string", format: "uuid" } },
            { name: "type", in: "query", schema: { $ref: "#/components/schemas/TransactionType" } },
            { name: "accountId", in: "query", schema: { type: "string", format: "uuid" } },
            { name: "search", in: "query", schema: { type: "string" } },
            { name: "sortOrder", in: "query", schema: { type: "string", enum: ["asc", "desc"], default: "desc" } },
          ],
          responses: okJson("Transactions grouped by date"),
        },
      },
      "/api/transactions/{id}": {
        get: {
          tags: ["Transactions"],
          operationId: "getTransaction",
          summary: "Get a single transaction by ID",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: okJson("Transaction details"),
        },
        patch: {
          tags: ["Transactions"],
          operationId: "updateTransaction",
          summary: "Partially update a transaction",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/TransactionPatch" },
              },
            },
          },
          responses: okJson("Updated transaction"),
        },
        delete: {
          tags: ["Transactions"],
          operationId: "deleteTransaction",
          summary: "Delete a transaction (confirm with user first)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: okJson("Transaction deleted"),
        },
      },
      "/api/accounts": {
        get: {
          tags: ["Reference Data"],
          operationId: "listAccounts",
          summary: "List active accounts",
          responses: okJson("List of accounts"),
        },
        post: {
          tags: ["Reference Data"],
          operationId: "createAccount",
          summary: "Create a new account",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/AccountInput" },
              },
            },
          },
          responses: okJson("Created account"),
        },
      },
      "/api/accounts/{id}": {
        get: {
          tags: ["Reference Data"],
          operationId: "getAccount",
          summary: "Get an account by ID",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: okJson("Account details"),
        },
        patch: {
          tags: ["Reference Data"],
          operationId: "updateAccount",
          summary: "Update an account (balance, name, default flag, etc.)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    name: { type: "string", minLength: 1, maxLength: 100 },
                    type: { type: "string", enum: ["bank", "cash", "credit_card"] },
                    balance: { type: "number", multipleOf: 0.01 },
                    color: { type: "string", pattern: "^#[0-9A-Fa-f]{6}$" },
                    icon: { type: "string", maxLength: 50 },
                    isDefault: { type: "boolean" },
                  },
                },
              },
            },
          },
          responses: okJson("Updated account"),
        },
      },
      "/api/categories": {
        get: {
          tags: ["Reference Data"],
          operationId: "listCategories",
          summary: "List active categories (with nested sub-categories)",
          responses: okJson("List of categories"),
        },
        post: {
          tags: ["Reference Data"],
          operationId: "createCategory",
          summary: "Create a new category",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CategoryInput" },
              },
            },
          },
          responses: okJson("Created category"),
        },
      },
      "/api/sub-categories": {
        get: {
          tags: ["Reference Data"],
          operationId: "listSubCategories",
          summary: "List active sub-categories, optionally filtered by categoryId",
          parameters: [{ name: "categoryId", in: "query", schema: { type: "string", format: "uuid" } }],
          responses: okJson("List of sub-categories"),
        },
        post: {
          tags: ["Reference Data"],
          operationId: "createSubCategory",
          summary: "Create a new sub-category under a category",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/SubCategoryInput" },
              },
            },
          },
          responses: okJson("Created sub-category"),
        },
      },
      "/api/summary": {
        get: {
          tags: ["Analytics"],
          operationId: "getSummary",
          summary: "Get income, expense, balance, 50/30/20 goals vs actuals, MoM changes, and recent transactions",
          parameters: [
            { name: "startDate", in: "query", required: true, schema: { type: "string", format: "date" } },
            { name: "endDate", in: "query", required: true, schema: { type: "string", format: "date" } },
          ],
          responses: okJson("Period summary"),
        },
      },
      "/api/summary/spending-breakdown": {
        get: {
          tags: ["Analytics"],
          operationId: "getSpendingBreakdown",
          summary: "Get spending grouped by category and sub-category",
          parameters: [
            { name: "startDate", in: "query", required: true, schema: { type: "string", format: "date" } },
            { name: "endDate", in: "query", required: true, schema: { type: "string", format: "date" } },
          ],
          responses: okJson("Spending breakdown"),
        },
      },
      "/api/budgets": {
        get: {
          tags: ["Budgets"],
          operationId: "getMonthlyBudget",
          summary: "Get (or initialize) a monthly budget with its items",
          parameters: [
            { name: "month", in: "query", schema: { type: "integer", minimum: 1, maximum: 12 } },
            { name: "year", in: "query", schema: { type: "integer", minimum: 2000, maximum: 2100 } },
            { name: "itemType", in: "query", schema: { type: "string", enum: ["limit", "payment", "all"] } },
            { name: "status", in: "query", schema: { type: "string", enum: ["paid", "unpaid", "overdue", "all"] } },
          ],
          responses: okJson("Monthly budget and items"),
        },
        post: {
          tags: ["Budgets"],
          operationId: "createBudgetItem",
          summary: "Add a limit or payment item to a monthly budget",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/BudgetItemInput" },
              },
            },
          },
          responses: okJson("Created budget item"),
        },
      },
      "/api/budgets/items/{itemId}": {
        patch: {
          tags: ["Budgets"],
          operationId: "updateBudgetItem",
          summary: "Update a budget item",
          parameters: [{ name: "itemId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    itemType: { type: "string", enum: ["limit", "payment"] },
                    categoryId: { type: ["string", "null"], format: "uuid" },
                    name: { type: "string", minLength: 1, maxLength: 100 },
                    amount: { type: "number", exclusiveMinimum: 0, multipleOf: 0.01 },
                    dueDay: { type: ["integer", "null"], minimum: 1, maximum: 31 },
                    isRecurring: { type: "boolean" },
                    accountId: { type: ["string", "null"], format: "uuid" },
                    notes: { type: ["string", "null"], maxLength: 1000 },
                  },
                },
              },
            },
          },
          responses: okJson("Updated budget item"),
        },
        delete: {
          tags: ["Budgets"],
          operationId: "deleteBudgetItem",
          summary: "Delete a budget item (confirm with user first)",
          parameters: [{ name: "itemId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: okJson("Budget item deleted"),
        },
      },
      "/api/budgets/items/{itemId}/pay": {
        post: {
          tags: ["Budgets"],
          operationId: "payBudgetItem",
          summary: "Mark a budget payment item as paid and record a transaction",
          parameters: [{ name: "itemId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/BudgetItemPaymentInput" },
              },
            },
          },
          responses: okJson("Budget item marked paid"),
        },
      },
      "/api/budget-goals": {
        get: {
          tags: ["Budgets"],
          operationId: "getBudgetGoal",
          summary: "Get the 50/30/20 budget allocation goal for a month",
          parameters: [
            { name: "month", in: "query", required: true, schema: { type: "integer", minimum: 1, maximum: 12 } },
            { name: "year", in: "query", required: true, schema: { type: "integer", minimum: 2020, maximum: 2100 } },
          ],
          responses: okJson("Budget goal percentages"),
        },
        post: {
          tags: ["Budgets"],
          operationId: "upsertBudgetGoal",
          summary: "Create or update the budget allocation goal for a month",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/BudgetGoalInput" },
              },
            },
          },
          responses: okJson("Saved budget goal"),
        },
        delete: {
          tags: ["Budgets"],
          operationId: "resetBudgetGoal",
          summary: "Reset a month's budget goal back to 50/30/20 defaults (confirm with user first)",
          parameters: [
            { name: "month", in: "query", required: true, schema: { type: "integer", minimum: 1, maximum: 12 } },
            { name: "year", in: "query", required: true, schema: { type: "integer", minimum: 2020, maximum: 2100 } },
          ],
          responses: okJson("Budget goal reset"),
        },
      },
      "/api/bills": {
        get: {
          tags: ["Bills"],
          operationId: "listBills",
          summary: "List recurring bills with monthly payment status",
          parameters: [
            { name: "month", in: "query", schema: { type: "integer", minimum: 1, maximum: 12 } },
            { name: "year", in: "query", schema: { type: "integer", minimum: 2000, maximum: 2100 } },
            { name: "categoryId", in: "query", schema: { type: "string", format: "uuid" } },
            { name: "subCategoryId", in: "query", schema: { type: "string", format: "uuid" } },
            { name: "isActive", in: "query", schema: { type: "boolean" } },
            {
              name: "status",
              in: "query",
              schema: { type: "string", enum: ["paid", "overdue", "due_today", "upcoming", "pending", "all"] },
            },
          ],
          responses: okJson("List of recurring bills"),
        },
        post: {
          tags: ["Bills"],
          operationId: "createBill",
          summary: "Create a recurring bill",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/BillInput" },
              },
            },
          },
          responses: okJson("Created bill"),
        },
      },
      "/api/bills/{id}": {
        get: {
          tags: ["Bills"],
          operationId: "getBill",
          summary: "Get a recurring bill by ID",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: okJson("Bill details"),
        },
        patch: {
          tags: ["Bills"],
          operationId: "updateBill",
          summary: "Update a recurring bill",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    name: { type: "string", minLength: 1, maxLength: 100 },
                    amount: { type: "number", exclusiveMinimum: 0, multipleOf: 0.01 },
                    categoryId: { type: ["string", "null"], format: "uuid" },
                    subCategoryId: { type: ["string", "null"], format: "uuid" },
                    accountId: { type: ["string", "null"], format: "uuid" },
                    dueDay: { type: "integer", minimum: 1, maximum: 31 },
                    notes: { type: ["string", "null"], maxLength: 1000 },
                    isActive: { type: "boolean" },
                  },
                },
              },
            },
          },
          responses: okJson("Updated bill"),
        },
        delete: {
          tags: ["Bills"],
          operationId: "deleteBill",
          summary: "Delete a recurring bill (confirm with user first)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: okJson("Bill deleted"),
        },
      },
      "/api/bills/{id}/pay": {
        post: {
          tags: ["Bills"],
          operationId: "payBill",
          summary: "Mark a recurring bill as paid for a given month/year",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
            { name: "month", in: "query", schema: { type: "integer", minimum: 1, maximum: 12 } },
            { name: "year", in: "query", schema: { type: "integer", minimum: 2000, maximum: 2100 } },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/BillPaymentInput" },
              },
            },
          },
          responses: okJson("Bill payment recorded"),
        },
      },
      "/api/networth": {
        get: {
          tags: ["Net Worth"],
          operationId: "getNetWorth",
          summary: "Get current total assets, liabilities, and net worth",
          responses: okJson("Current net worth summary"),
        },
      },
      "/api/networth/history": {
        get: {
          tags: ["Net Worth"],
          operationId: "getNetWorthHistory",
          summary: "Get historical net worth snapshots",
          parameters: [
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 12 } },
          ],
          responses: okJson("Historical net worth snapshots"),
        },
      },
      "/api/networth/snapshot": {
        post: {
          tags: ["Net Worth"],
          operationId: "createNetWorthSnapshot",
          summary: "Record a new net worth snapshot for today",
          responses: okJson("Snapshot created"),
        },
      },
      "/api/assets": {
        get: {
          tags: ["Net Worth"],
          operationId: "listAssets",
          summary: "List assets",
          responses: okJson("List of assets"),
        },
        post: {
          tags: ["Net Worth"],
          operationId: "createAsset",
          summary: "Create an asset",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/AssetInput" },
              },
            },
          },
          responses: okJson("Created asset"),
        },
      },
      "/api/assets/{id}": {
        get: {
          tags: ["Net Worth"],
          operationId: "getAsset",
          summary: "Get an asset and its valuations",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: okJson("Asset details"),
        },
        put: {
          tags: ["Net Worth"],
          operationId: "updateAsset",
          summary: "Update an asset",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/AssetInput" },
              },
            },
          },
          responses: okJson("Updated asset"),
        },
        post: {
          tags: ["Net Worth"],
          operationId: "addAssetValuation",
          summary: "Record a new valuation snapshot for an asset",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/AssetValuationInput" },
              },
            },
          },
          responses: okJson("Valuation added"),
        },
      },
      "/api/liabilities": {
        get: {
          tags: ["Net Worth"],
          operationId: "listLiabilities",
          summary: "List liabilities",
          responses: okJson("List of liabilities"),
        },
        post: {
          tags: ["Net Worth"],
          operationId: "createLiability",
          summary: "Create a liability",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/LiabilityInput" },
              },
            },
          },
          responses: okJson("Created liability"),
        },
      },
      "/api/liabilities/{id}": {
        get: {
          tags: ["Net Worth"],
          operationId: "getLiability",
          summary: "Get a liability and its payments",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: okJson("Liability details"),
        },
        put: {
          tags: ["Net Worth"],
          operationId: "updateLiability",
          summary: "Update a liability",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/LiabilityInput" },
              },
            },
          },
          responses: okJson("Updated liability"),
        },
        post: {
          tags: ["Net Worth"],
          operationId: "addLiabilityPayment",
          summary: "Record a payment against a liability",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/LiabilityPaymentInput" },
              },
            },
          },
          responses: okJson("Payment recorded"),
        },
      },
    },
  };
}

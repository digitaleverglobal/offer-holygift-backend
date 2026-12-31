const catchAsync = require("../../../shared/catchAsync");
const sendResponse = require("../../../shared/sendResponse");
const pick = require("../../../shared/pick");
const OrderService = require("./order.service");
const OrderFraudCheckService = require("./orderFraudCheck.service");
const TrackingService = require("../tracking/tracking.service");
const { getClientIp, isTrustedProxyRequest } = require("../../utils/clientIp");
const ApiError = require("../../../error/ApiError");

const createOrder = catchAsync(async (req, res) => {
  // Attribution saved with the order is rebuilt server-side; the client's copy is
  // only a source for its own browser cookies (fbp/fbc) and page URL.
  const tracking = await TrackingService.buildOrderTracking(req.body.tracking || {}, req);
  // Admin dashboard previews of a landing page place real orders but must not
  // count as Purchases. Setting the flag can only suppress a conversion.
  const trackPurchase = req.body.trackingDisabled !== true;
  const { trackingDisabled, ...body } = req.body;
  const result = await OrderService.createOrderInDB(
    { ...body, tracking, ipAddress: getClientIp(req) },
    {
      // Only a newly created website order counts as a Purchase; replays of the
      // same checkout return the saved order without queuing anything.
      onCreated: trackPurchase
        ? (order) => TrackingService.enqueuePurchase(order).catch((error) => {
          console.error(JSON.stringify({ scope: "meta_capi", orderId: order.Id, error: error.message }));
        })
        : undefined,
    },
  );
  if (trackPurchase) {
    // Same event_id and server-calculated values for the browser Pixel copy.
    const purchase = TrackingService.buildPurchaseData(result);
    result.purchaseEventId = purchase.eventId;
    result.purchaseTracking = purchase;
  }
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Order created successfully",
    data: result,
  });
});

const createStaffOrder = catchAsync(async (req, res) => {
  const result = await OrderService.createStaffOrderInDB(req.body);
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Order created successfully",
    data: result,
  });
});

const saveIncompleteOrder = catchAsync(async (req, res) => {
  const result = await OrderService.saveIncompleteOrderInDB({
    ...req.body,
    ipAddress: getClientIp(req),
  });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Incomplete order saved successfully",
    data: result,
  });
});

const getOrders = catchAsync(async (req, res) => {
  const filters = pick(req.query, [
    "status",
    "search",
    "fromDate",
    "toDate",
    "assignedEmployeeId",
    "ids",
    "productId",
    "variationId",
    "printStatus",
  ]);
  const paginationOptions = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);
  const result = await OrderService.getOrdersFromDB(filters, paginationOptions, req.user);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Orders fetched successfully",
    meta: result.meta,
    data: result.data,
  });
});

const getOrderItemSummary = catchAsync(async (req, res) => {
  const filters = pick(req.query, [
    "status",
    "search",
    "fromDate",
    "toDate",
    "assignedEmployeeId",
    "ids",
    "productId",
    "variationId",
    "printStatus",
  ]);
  const data = await OrderService.getOrderItemSummaryFromDB(filters, req.user);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Order item summary fetched successfully",
    data,
  });
});

const markStickersPrinted = catchAsync(async (req, res) => {
  const result = await OrderService.markStickersPrintedInDB(req.body.orderIds);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Order stickers marked as printed",
    data: result,
  });
});

const getOrderStatusCounts = catchAsync(async (req, res) => {
  const result = await OrderService.getOrderStatusCountsFromDB(req.user);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Order status counts fetched successfully",
    data: result,
  });
});

const getOrderById = catchAsync(async (req, res) => {
  const result = await OrderService.getOrderByIdFromDB(req.params.id, req.user);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Order fetched successfully",
    data: result,
  });
});

const getOrderFraudCheck = catchAsync(async (req, res) => {
  const result = await OrderFraudCheckService.getFraudCheckFromDB(req.params.id, {
    refresh: req.query.refresh === "1" || req.query.refresh === "true",
  });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Order fraud check fetched successfully",
    data: result,
  });
});

const getAssignableEmployees = catchAsync(async (req, res) => {
  const result = await OrderService.getAssignableEmployeesFromDB();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Assignable employees fetched successfully",
    data: result,
  });
});

const bulkAssignOrdersToEmployee = catchAsync(async (req, res) => {
  const result = await OrderService.bulkAssignOrdersToEmployeeInDB(
    req.body.orderIds || [],
    req.body.employeeId,
    req.user,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Orders assigned successfully",
    data: result,
  });
});

const trackOrdersByPhone = catchAsync(async (req, res) => {
  const result = await OrderService.trackOrdersByPhoneFromDB(req.query.phone, req.query.invoiceId, {
    includeHistory: req.query.history === "true",
  });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Orders tracked successfully",
    data: result,
  });
});

const sendReconfirmOtp = catchAsync(async (req, res) => {
  const result = await OrderService.sendOrderReconfirmOtpInDB(req.params.id, req.body);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: result.alreadyConfirmed
      ? "Order is already confirmed"
      : "OTP sent successfully",
    data: result,
  });
});

const verifyReconfirmOtp = catchAsync(async (req, res) => {
  const result = await OrderService.verifyOrderReconfirmOtpInDB(req.params.id, req.body);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Order confirmed successfully",
    data: result,
  });
});

const updateOrder = catchAsync(async (req, res) => {
  const result = await OrderService.updateOrderInDB(req.params.id, req.body);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Order updated successfully",
    data: result,
  });
});

const updateOrderStatus = catchAsync(async (req, res) => {
  const result = await OrderService.updateOrderStatusInDB(req.params.id, req.body.status, req.user.Id);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Order status updated successfully",
    data: result,
  });
});

const bulkUpdateOrderStatus = catchAsync(async (req, res) => {
  const result = await OrderService.bulkUpdateOrderStatusInDB(
    req.body.orderIds || [],
    req.body.status,
    req.user.Id,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: `${result.updated} orders status updated successfully`,
    data: result,
  });
});

const sendOrderToSteadfast = catchAsync(async (req, res) => {
  const result = await OrderService.sendOrderToSteadfastInDB(req.params.id, req.body);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Order sent to Steadfast successfully",
    data: result,
  });
});

const sendOrderToPathao = catchAsync(async (req, res) => {
  const result = await OrderService.sendOrderToPathaoInDB(req.params.id, req.body);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Order sent to Pathao successfully",
    data: result,
  });
});

const bulkSendOrdersToSteadfast = catchAsync(async (req, res) => {
  const result = await OrderService.bulkSendOrdersToSteadfastInDB(req.body.orderIds || [], req.body);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Orders sent to Steadfast successfully",
    data: result,
  });
});

const bulkSendOrdersToPathao = catchAsync(async (req, res) => {
  const result = await OrderService.bulkSendOrdersToPathaoInDB(req.body.orderIds || [], req.body);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Orders sent to Pathao successfully",
    data: result,
  });
});

const syncSteadfastStatus = catchAsync(async (req, res) => {
  const result = await OrderService.syncSteadfastStatusInDB(req.params.id);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Steadfast status synced successfully",
    data: result,
  });
});

const syncPathaoStatus = catchAsync(async (req, res) => {
  const result = await OrderService.syncPathaoStatusInDB(req.params.id);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Pathao status synced successfully",
    data: result,
  });
});

const getSteadfastBalance = catchAsync(async (req, res) => {
  const result = await OrderService.getSteadfastBalanceFromProvider();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Steadfast balance fetched successfully",
    data: result,
  });
});

const createSteadfastReturnRequest = catchAsync(async (req, res) => {
  const result = await OrderService.createSteadfastReturnRequestInDB(req.params.id, req.body.reason);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Steadfast return request created successfully",
    data: result,
  });
});

const getSteadfastReturnRequests = catchAsync(async (req, res) => {
  const result = await OrderService.getSteadfastReturnRequestsFromProvider();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Steadfast return requests fetched successfully",
    data: result,
  });
});

const getSteadfastPayments = catchAsync(async (req, res) => {
  const result = await OrderService.getSteadfastPaymentsFromProvider(req.params.paymentId);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Steadfast payments fetched successfully",
    data: result,
  });
});

const getSteadfastPoliceStations = catchAsync(async (req, res) => {
  const result = await OrderService.getSteadfastPoliceStationsFromProvider();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Steadfast police stations fetched successfully",
    data: result,
  });
});

const deleteOrder = catchAsync(async (req, res) => {
  const result = await OrderService.deleteOrderFromDB(req.params.id);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: result.message,
    data: null,
  });
});

const OrderController = {
  createOrder,
  createStaffOrder,
  saveIncompleteOrder,
  getOrders,
  getOrderStatusCounts,
  getOrderItemSummary,
  getOrderById,
  getOrderFraudCheck,
  getAssignableEmployees,
  bulkAssignOrdersToEmployee,
  trackOrdersByPhone,
  sendReconfirmOtp,
  verifyReconfirmOtp,
  updateOrder,
  updateOrderStatus,
  bulkUpdateOrderStatus,
  sendOrderToSteadfast,
  sendOrderToPathao,
  bulkSendOrdersToSteadfast,
  bulkSendOrdersToPathao,
  syncSteadfastStatus,
  syncPathaoStatus,
  getSteadfastBalance,
  createSteadfastReturnRequest,
  getSteadfastReturnRequests,
  getSteadfastPayments,
  getSteadfastPoliceStations,
  deleteOrder,
  markStickersPrinted,
};

// Server-to-server only (the Next.js payment routes): the shared proxy secret must match.
const requireProxySecret = (req) => {
  if (!isTrustedProxyRequest(req)) throw new ApiError(403, "Forbidden");
};

const getOnlinePaymentInternal = catchAsync(async (req, res) => {
  requireProxySecret(req);
  const result = await OrderService.getOnlinePaymentForOrder(req.params.invoiceId);
  sendResponse(res, { statusCode: 200, success: true, message: "Order payment fetched", data: result });
});

const recordOnlinePaymentInternal = catchAsync(async (req, res) => {
  requireProxySecret(req);
  const result = await OrderService.recordOnlinePaymentForOrder(req.params.invoiceId, pick(req.body || {}, ["status", "tranId", "valId", "amount"]));
  sendResponse(res, { statusCode: 200, success: true, message: "Order payment recorded", data: result });
});

Object.assign(OrderController, { getOnlinePaymentInternal, recordOnlinePaymentInternal });

module.exports = OrderController;

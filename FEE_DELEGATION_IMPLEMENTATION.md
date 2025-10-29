# Fee Delegation Implementation Summary

## Overview
The fee delegation system allows users to create transactions where:
- **Sender wallet** funds the transaction outputs
- **Delegator wallet** (optional) pays the network fee
- If no delegator wallet is specified, the platform's configured delegator key is used

## Backend Implementation

### 1. Service Layer (`backend/src/services/feeDelegationService.js`)

#### Key Features:
- **Dual wallet support**: Accepts both `walletId` (sender) and optional `delegatorWalletId` (fee payer)
- **Ownership validation**: Ensures delegator wallet belongs to the same user
- **Smart change calculation**: 
  - With delegator: sender change = `totalInput - totalOutput` (fee NOT deducted)
  - Without delegator: sender change = `totalInput - totalOutput - fee`
- **Fee payment logic**:
  - If `delegatorWalletId` provided: uses delegator wallet UTXOs and signs with that wallet's private key
  - Otherwise: falls back to configured `BSV_PRIVATE_KEY` from environment

#### Main Methods:
```javascript
// Create request with optional delegator
createFeeDelegationRequest(userId, {
  walletId,              // Required: sender wallet
  delegatorWalletId,     // Optional: fee payer wallet
  outputs,               // Required: transaction outputs
  feeRate,               // Optional: custom fee rate
  metadata               // Optional: additional data
})

// Build transaction with proper change calculation
buildTransaction(request)

// Add fee payment from delegator or platform
addFeePayment(transaction, request)
```

#### Validation:
- Sender wallet must exist and belong to user
- Delegator wallet (if provided) must exist and belong to same user
- Sender must have enough UTXOs to cover outputs
- Delegator must have UTXO ≥ `estimatedFee + 16 sats`

### 2. Controller Layer (`backend/src/controllers/feeDelegationController.js`)

Routes through standard controller methods:
- `createRequest` - Creates fee delegation request
- `processRequest` - Processes and broadcasts transaction
- `getRequest` - Retrieves specific request
- `getRequests` - Lists user's requests
- `cancelRequest` - Cancels pending request
- `getFeeEstimation` - Estimates transaction fee
- `getDelegatorStatus` - Checks platform delegator status
- `getStats` - Returns delegation statistics

### 3. Routes (`backend/src/routes/feeDelegationRoutes.js`)

#### Validation Rules:
```javascript
createRequestValidation = [
  body('walletId').isUUID(),
  body('delegatorWalletId').optional().isUUID(),  // NEW
  body('outputs').isArray({ min: 1 }),
  body('outputs.*.address').notEmpty(),
  body('outputs.*.amount').isInt({ min: 1 }),
  body('feeRate').optional().isFloat({ min: 0.1 }),
  body('metadata').optional().isObject()
]
```

#### Endpoints:
- `POST /api/fee-delegation/requests` - Create request
- `POST /api/fee-delegation/requests/:requestId/process` - Process request
- `GET /api/fee-delegation/requests` - List requests
- `GET /api/fee-delegation/requests/:requestId` - Get request
- `POST /api/fee-delegation/requests/:requestId/cancel` - Cancel request
- `GET /api/fee-delegation/fee-estimation` - Get fee estimate
- `GET /api/fee-delegation/delegator/status` - Get delegator status
- `GET /api/fee-delegation/stats` - Get statistics

### 4. Route Registration (`backend/src/routes/index.js`)

Fee delegation routes are mounted at `/api/fee-delegation`

## Frontend Implementation

### 1. API Client (`frontend/src/services/api.js`)

```javascript
export const feeDelegationAPI = {
  createRequest: (requestData) => api.post('/fee-delegation/requests', requestData),
  getRequests: (params) => api.get('/fee-delegation/requests', { params }),
  getRequest: (requestId) => api.get(`/fee-delegation/requests/${requestId}`),
  processRequest: (requestId, data) => api.post(`/fee-delegation/requests/${requestId}/process`, data),
  cancelRequest: (requestId) => api.post(`/fee-delegation/requests/${requestId}/cancel`),
  getFeeEstimation: (params) => api.get('/fee-delegation/fee-estimation', { params }),
  getDelegatorStatus: () => api.get('/fee-delegation/delegator/status'),
  getStats: () => api.get('/fee-delegation/stats'),
}
```

### 2. Create Fee Delegation Modal (`frontend/src/components/FeeDelegation/CreateFeeDelegationModal.jsx`)

#### Form State:
```javascript
const [formData, setFormData] = useState({
  walletId: '',              // Sender wallet
  delegatorWalletId: '',     // Fee payer wallet (optional)
  outputs: [{ address: '', amount: '' }],
  feeRate: '',
  metadata: {}
})
```

#### UI Components:
1. **Sender Wallet Select** (Required)
   - Label: "Select Wallet *"
   - Shows wallet name and balance

2. **Delegator Wallet Select** (Optional) - NEW
   - Label: "Delegator Wallet (Fee Payer) — Optional"
   - Default option: "Use platform delegator"
   - Help text: "If selected, this wallet will fund the network fee; the sender wallet only pays outputs."

3. **Transaction Outputs**
   - Dynamic list with add/remove
   - Address validation (BSV format)
   - Amount validation (≥ 16 satoshis / 0.00000016 BSV)

4. **Custom Fee Rate** (Optional)
   - Minimum: 0.1 sat/byte
   - Default: uses platform default

5. **Transaction Summary**
   - Total amount
   - Output count
   - Estimated fee (if available)
   - Transaction size estimate

#### Request Payload:
```javascript
const requestData = {
  walletId: formData.walletId,
  outputs: formData.outputs.map(output => ({
    address: output.address.trim(),
    amount: Math.floor(parseFloat(output.amount) * 100000000) // Convert to satoshis
  })),
  feeRate: formData.feeRate ? parseFloat(formData.feeRate) : undefined,
  metadata: formData.metadata
}

// Add delegator wallet if selected
if (formData.delegatorWalletId) {
  requestData.delegatorWalletId = formData.delegatorWalletId
}
```

## Transaction Flow

### With Delegator Wallet:
1. User selects sender wallet (has UTXOs for outputs)
2. User selects delegator wallet (has UTXO for fee)
3. Backend creates transaction:
   - Inputs from sender wallet → cover outputs
   - Input from delegator wallet → cover fee
   - Output to recipients
   - Change to sender (if any, without fee deduction)
   - Change to delegator (if any, from fee UTXO)
4. Transaction signed with:
   - Sender wallet private keys (for sender inputs)
   - Delegator wallet private key (for fee input)
5. Broadcast to network

### Without Delegator Wallet (Platform Pays):
1. User selects sender wallet
2. Backend creates transaction:
   - Inputs from sender wallet → cover outputs
   - Input from platform delegator → cover fee
   - Output to recipients
   - Change to sender (if any, fee deducted)
   - Change to platform delegator (if any)
3. Transaction signed with:
   - Sender wallet private keys
   - Platform delegator key (from `BSV_PRIVATE_KEY` env)
4. Broadcast to network

## Configuration

### Environment Variables:
```bash
# Platform delegator (fallback when no delegator wallet selected)
BSV_PRIVATE_KEY=<platform_delegator_private_key>

# Fee rate (default if not specified in request)
BSV_FEE_RATE=0.05  # satoshis per byte

# Network
BSV_NETWORK=testnet  # or mainnet
```

## Dust Limits

All dust limits updated to **16 satoshis**:
- Minimum output amount: 16 sats
- Minimum change output: 16 sats
- Fee UTXO selection: `estimatedFee + 16` sats

## Testing Checklist

### Backend:
- [ ] Create request with sender wallet only (platform pays fee)
- [ ] Create request with both sender and delegator wallets
- [ ] Verify delegator wallet ownership validation
- [ ] Verify sender change calculation (with/without delegator)
- [ ] Verify fee input selection from delegator wallet
- [ ] Verify transaction signing with correct private keys
- [ ] Test with 16 satoshi outputs
- [ ] Test insufficient funds scenarios

### Frontend:
- [ ] Sender wallet selection works
- [ ] Delegator wallet selection works (optional)
- [ ] "Use platform delegator" option works
- [ ] Output validation (address format, minimum amount)
- [ ] Fee estimation displays correctly
- [ ] Request creation succeeds
- [ ] Error messages display properly
- [ ] Form reset on close/success

### Integration:
- [ ] End-to-end transaction with delegator wallet
- [ ] End-to-end transaction with platform delegator
- [ ] Verify correct UTXO consumption
- [ ] Verify correct change outputs
- [ ] Verify transaction broadcasts successfully
- [ ] Verify UTXO pool updates after broadcast

## Security Considerations

1. **Wallet Ownership**: Delegator wallet must belong to the same user as sender wallet
2. **Private Key Handling**: Private keys never leave the backend, used only for signing
3. **UTXO Selection**: Only available (non-reserved) UTXOs are used
4. **Fee Validation**: Fee rate must be reasonable (≥ 0.1 sat/byte)
5. **Output Validation**: All outputs must meet dust limit (≥ 16 sats)
6. **Request Expiration**: Requests expire after 30 minutes
7. **Status Tracking**: Requests can only be processed once

## Error Handling

Common errors and their meanings:
- `Wallet not found` - Sender wallet doesn't exist or access denied
- `Delegator wallet not found or access denied` - Delegator wallet doesn't belong to user
- `No UTXOs available` - Sender wallet has no spendable UTXOs
- `Insufficient funds` - Sender can't cover outputs
- `Fee delegator has insufficient funds` - Delegator can't cover fee
- `Missing delegator private key for selected UTXO` - UTXO data incomplete
- `Request already processed` - Attempting to process completed request
- `Request has expired` - Request older than 30 minutes

## Future Enhancements

Potential improvements:
1. Multi-signature delegator wallets
2. Fee delegation marketplace (users pay for delegation)
3. Batch fee delegation (multiple transactions)
4. Smart fee estimation based on network conditions
5. Delegator wallet balance monitoring/alerts
6. Fee delegation analytics dashboard
7. Automatic delegator wallet top-up
8. Fee delegation limits/quotas per user

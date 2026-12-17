# Frontend Printer Integration

## How It Works

The POS app now supports direct thermal printer printing with server-side integration.

## User Flow

1. **Click Print** on bill page
2. **Printer Selection Dialog** appears
3. **Select Printer** from list
4. **Confirm Print** → Bill sends to backend
5. **Backend connects** to printer via ESC/POS
6. **Bill prints** on thermal printer

## API Endpoints

### Test Printer Connection
```
POST /api/print/test/{printerId}
Headers: { Authorization: "Bearer <token>" }

Response: { success: true, printer: "Thermal 80mm" }
```

### Print Bill
```
POST /api/print/bill
Headers: { Authorization: "Bearer <token>" }
Body: {
  "printerId": "thermal-80",
  "billData": {
    "billNo": "123",
    "billType": "DINE IN • TABLE 2",
    "items": [
      { "name": "Item Name", "qty": 1, "amount": 100 }
    ],
    "total": 100,
    "paymentMethod": "Cash",
    "timestamp": "10 Dec 2026, 10:38 pm"
  }
}

Response: { success: true, printer: "Thermal 80mm" }
```

### Get Available Printers
```
GET /api/print/printers
Headers: { Authorization: "Bearer <token>" }

Response: [
  { "id": "thermal-80", "name": "Thermal 80mm", "host": "192.168.1.100", "port": 9100 },
  { "id": "thermal-58", "name": "Thermal 58mm", "host": "192.168.1.101", "port": 9100 }
]
```

## Printer Dialog Implementation

The printer selection dialog in the frontend is built with:

```javascript
function showPrinterDialog(callback) {
  // Shows list of available printers
  // User selects one
  // Saves selection to localStorage
  // Calls callback with selected printer ID
}

function printThermalBill(o) {
  // Show printer dialog
  showPrinterDialog((selectedPrinter) => {
    if (!selectedPrinter) return;
    
    // Format bill data
    const billData = {
      billNo: orderNoOf(o),
      billType: 'DINE IN • TABLE 2',
      items: o.items.map(item => ({
        name: item.name,
        qty: item.qty,
        amount: item.total
      })),
      total: o.total,
      paymentMethod: o.paymentMethod,
      timestamp: new Date().toLocaleString('en-IN')
    };
    
    // Send to backend
    fetch('/api/print/bill', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        printerId: selectedPrinter,
        billData: billData
      })
    })
    .then(r => r.json())
    .then(result => {
      console.log('✅ Printed to:', result.printer);
      ctx.toast(`✓ Printed to ${result.printer}`);
    })
    .catch(err => {
      console.error('Print failed:', err);
      ctx.toast('Print failed: ' + err.message);
    });
  });
}
```

## Printer Selection Dialog

The dialog shows in the payment flow when user clicks Print:

```
╔══════════════════════════════╗
║      Select Printer          ║
║  Choose which printer to use  ║
╠══════════════════════════════╣
║ ◉ Default Printer            ║
║ ○ Thermal Printer (80mm)     ║
║ ○ Thermal Printer (58mm)     ║
║ ○ POS Printer 1              ║
║ ○ POS Printer 2              ║
╠══════════════════════════════╣
║ [Cancel]      [Print]        ║
╚══════════════════════════════╝
```

## Customizing Printers

Edit the printer list in `showPrinterDialog()`:

```javascript
const printerOptions = [
  { name: 'Default Printer', id: 'default' },
  { name: 'Thermal Printer (80mm)', id: 'thermal-80' },
  { name: 'Thermal Printer (58mm)', id: 'thermal-58' },
  // Add more as needed
];
```

## LocalStorage

The app saves the user's last selected printer:

```javascript
// Save selection
localStorage.setItem('pos_selected_printer', 'thermal-80');

// Load selection
const saved = localStorage.getItem('pos_selected_printer') || 'default';
```

## Bill Format

The thermal printer formats bills automatically:

```
        AL-GAZI
   Multi-Cuisine Restaurant
═════════════════════════════
            RECEIPT
═════════════════════════════

Order #123
10 Dec 2026, 10:38 pm

QTY  ITEM              AMT
─────────────────────────────
 1   Veg Fried Rice    120
 2   Butter Naan        80
 1   Chai               30
─────────────────────────────
     TOTAL: ₹230

Payment: Cash

   Thank you, visit again!
```

## Fallback: Browser Print Dialog

If backend printing fails, users can still use the browser's native print dialog:

1. The app falls back to `window.print()`
2. Shows browser print dialog
3. User can select any installed printer
4. PDF download option is available

## Testing

To test without a physical printer:

1. **Redirect to PDF**: Change backend to generate PDF instead
2. **Use Print Simulator**: Virtual printer software
3. **Network Printer**: Share your computer's printer on network
4. **Mock Testing**: Use test print service

## Troubleshooting

### "Printer not found"
- Check printer ID in dialog matches backend config
- Verify IP address in print-service.js

### "Connection timeout"
- Check printer is powered on
- Verify network connectivity
- Test with `node backend/test-printer.js`

### "Nothing prints"
- Check printer has paper
- Verify print job reached backend
- Check backend logs for errors

### "Wrong format"
- Ensure printer supports ESC/POS
- Check paper width matches printer (58mm or 80mm)

## Bill Customization

Edit bill formatting in `ThermalPrinterService.formatBill()`:

```javascript
// Add logo, footer, barcode, etc.
// Adjust font sizes and spacing
// Change alignment and styling
```

## Performance Tips

✅ Cache printer list on first load  
✅ Save printer preference  
✅ Show loading indicator during print  
✅ Handle offline gracefully  
✅ Log print failures for debugging  

## Support

For issues with printer integration:
1. Check THERMAL_PRINTER_SETUP.md
2. Test with backend/test-printer.js
3. Review backend logs
4. Check printer manufacturer specs

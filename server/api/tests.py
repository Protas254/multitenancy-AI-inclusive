import io
from django.test import TestCase
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient
from api.models import User, Tenant, Membership, Category, Supplier, Product, StockMovement

class BulkUploadProductTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username="testuser",
            email="testuser@example.com",
            password="testpassword123",
            name="Test User"
        )
        self.tenant = Tenant.objects.create(
            name="Test Retailer",
            slug="testretailer",
            currency="KES",
            is_active=True
        )
        self.membership = Membership.objects.create(
            user=self.user,
            tenant=self.tenant,
            role="owner"
        )
        self.client.force_authenticate(user=self.user)
        self.auth_headers = {"HTTP_X_TENANT_ID": self.tenant.id}

    def test_download_template(self):
        response = self.client.get("/api/v1/products/template/", **self.auth_headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "text/csv; charset=utf-8")
        self.assertIn("Name,Category,SKU,Barcode", response.content.decode("utf-8"))

    def test_bulk_upload_csv_file(self):
        csv_content = (
            "Name,Category,SKU,Barcode,Buying Price,Selling Price,Current Stock,Min Stock Level,Supplier,Description\n"
            "Sugar 1kg,Groceries,SKU-SUGAR-01,1122334455,120,150,40,10,Mumias Sugar,Fine white sugar\n"
            "Salt 500g,Groceries,SKU-SALT-02,2233445566,30,45,100,20,Kensalt,Iodized table salt\n"
        )
        uploaded_file = SimpleUploadedFile(
            "products.csv",
            csv_content.encode("utf-8"),
            content_type="text/csv"
        )

        response = self.client.post(
            "/api/v1/products/bulk-upload/",
            {"file": uploaded_file},
            format="multipart",
            **self.auth_headers
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertTrue(data["success"])
        self.assertEqual(data["total"], 2)
        self.assertEqual(data["created"], 2)
        self.assertEqual(data["updated"], 0)
        self.assertEqual(data["failed"], 0)

        # Check that products exist in db
        sugar = Product.objects.get(tenant=self.tenant, sku="SKU-SUGAR-01")
        self.assertEqual(sugar.name, "Sugar 1kg")
        self.assertEqual(sugar.selling_price, 150)
        self.assertEqual(sugar.current_stock, 40)
        self.assertEqual(sugar.category.name, "Groceries")
        self.assertEqual(sugar.supplier.name, "Mumias Sugar")

        # Check stock movement created
        movement = StockMovement.objects.filter(tenant=self.tenant, product=sugar).first()
        self.assertIsNotNone(movement)
        self.assertEqual(movement.quantity, 40)

    def test_bulk_upload_update_existing_product(self):
        # Create existing product
        cat = Category.objects.create(tenant=self.tenant, name="Beverages")
        Product.objects.create(
            tenant=self.tenant,
            name="Soda 500ml",
            sku="SKU-SODA-01",
            category=cat,
            buying_price=40,
            selling_price=60,
            current_stock=10
        )

        csv_content = (
            "Name,Category,SKU,Barcode,Buying Price,Selling Price,Current Stock,Min Stock Level,Supplier,Description\n"
            "Soda 500ml Cold,Beverages,SKU-SODA-01,,45,70,25,5,,Updated chilled soda\n"
        )
        uploaded_file = SimpleUploadedFile(
            "update.csv",
            csv_content.encode("utf-8"),
            content_type="text/csv"
        )

        response = self.client.post(
            "/api/v1/products/bulk-upload/",
            {"file": uploaded_file, "update_existing": "true"},
            format="multipart",
            **self.auth_headers
        )

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["created"], 0)
        self.assertEqual(data["updated"], 1)

        updated_prod = Product.objects.get(tenant=self.tenant, sku="SKU-SODA-01")
        self.assertEqual(updated_prod.name, "Soda 500ml Cold")
        self.assertEqual(updated_prod.selling_price, 70)
        self.assertEqual(updated_prod.current_stock, 25)

    def test_bulk_upload_json_payload(self):
        payload = {
            "products": [
                {
                    "name": "Tea Leaves 250g",
                    "category": "Beverages",
                    "sku": "SKU-TEA-01",
                    "sellingPrice": 110,
                    "buyingPrice": 90,
                    "currentStock": 35
                }
            ]
        }
        response = self.client.post(
            "/api/v1/products/bulk-upload/",
            payload,
            format="json",
            **self.auth_headers
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["created"], 1)
        tea = Product.objects.get(tenant=self.tenant, sku="SKU-TEA-01")
        self.assertEqual(tea.name, "Tea Leaves 250g")

    def test_bulk_upload_with_errors(self):
        csv_content = (
            "Name,Category,SKU,Barcode,Buying Price,Selling Price,Current Stock,Min Stock Level,Supplier,Description\n"
            ",Beverages,SKU-NONAME,,45,70,25,5,,Product without name\n"
            "Coffee 100g,Beverages,SKU-COFFEE,,150,200,10,2,Dormans,Instant coffee\n"
        )
        uploaded_file = SimpleUploadedFile(
            "test_err.csv",
            csv_content.encode("utf-8"),
            content_type="text/csv"
        )
        response = self.client.post(
            "/api/v1/products/bulk-upload/",
            {"file": uploaded_file},
            format="multipart",
            **self.auth_headers
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["total"], 2)
        self.assertEqual(data["created"], 1)
        self.assertEqual(data["failed"], 1)
        self.assertEqual(len(data["errors"]), 1)
        self.assertEqual(data["errors"][0]["row"], 1)


class TenantApprovalFlowTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_registration_creates_pending_tenant_requiring_approval(self):
        payload = {
            "fullName": "Jane Merchant",
            "email": "jane@merchant.co.ke",
            "phone": "+254712345678",
            "password": "SecurePassword123!",
            "businessName": "Jane Fresh Store",
            "businessCategory": "Retail Supermarket and Grocery",
            "location": "Nairobi, Kilimani",
            "address": "Argwings Kodhek Rd",
            "currency": "KES",
            "plan": "growth",
            "products": [
                {"name": "Apples 1kg", "buyingPrice": 100, "sellingPrice": 150, "stock": 25}
            ]
        }
        res = self.client.post("/api/v1/auth/register/", payload, format="json")
        self.assertEqual(res.status_code, 201)
        data = res.json()
        self.assertTrue(data.get("pendingActivation"))
        self.assertNotIn("token", data)

        tenant = Tenant.objects.get(name="Jane Fresh Store")
        self.assertEqual(tenant.status, "pending")
        self.assertFalse(tenant.is_active)
        self.assertEqual(Product.objects.filter(tenant=tenant).count(), 1)

    def test_pending_tenant_cannot_login_until_admin_approves(self):
        user = User.objects.create_user(
            username="pending_owner@store.co.ke",
            email="pending_owner@store.co.ke",
            password="OwnerPassword123!",
            name="Pending Owner"
        )
        tenant = Tenant.objects.create(
            name="Awaiting Store Ltd",
            slug="awaiting-store",
            status="pending",
            is_active=False
        )
        Membership.objects.create(user=user, tenant=tenant, role="owner")

        # Attempt to login while pending
        login_res = self.client.post("/api/v1/auth/login/", {
            "email": "pending_owner@store.co.ke",
            "password": "OwnerPassword123!"
        }, format="json")
        self.assertEqual(login_res.status_code, 403)
        self.assertTrue(login_res.json().get("pendingActivation"))

        # Admin approves tenant
        tenant.status = "active"
        tenant.is_active = True
        tenant.save()

        # Login attempt after approval succeeds
        approved_login_res = self.client.post("/api/v1/auth/login/", {
            "email": "pending_owner@store.co.ke",
            "password": "OwnerPassword123!"
        }, format="json")
        self.assertEqual(approved_login_res.status_code, 200)
        self.assertIn("token", approved_login_res.json())

    def test_forgot_and_reset_password_flow(self):
        user = User.objects.create_user(
            username="reset_user@store.co.ke",
            email="reset_user@store.co.ke",
            password="OldPassword123!",
            name="Reset User"
        )
        # Request password reset
        forgot_res = self.client.post("/api/v1/auth/forgot-password/", {
            "email": "reset_user@store.co.ke"
        }, format="json")
        self.assertEqual(forgot_res.status_code, 200)

        # Generate tokens directly to test reset endpoint
        from django.contrib.auth.tokens import default_token_generator
        from django.utils.http import urlsafe_base64_encode
        from django.utils.encoding import force_bytes

        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)

        # Confirm password reset
        reset_res = self.client.post("/api/v1/auth/reset-password/", {
            "uid": uid,
            "token": token,
            "password": "BrandNewPassword123!"
        }, format="json")
        self.assertEqual(reset_res.status_code, 200)

        # Verify new password works
        user.refresh_from_db()
        self.assertTrue(user.check_password("BrandNewPassword123!"))

    def test_inquiry_lead_creation(self):
        payload = {
            "name": "Kiprono Arap",
            "email": "kiprono@eldoretchemists.co.ke",
            "phone": "+254711223344",
            "businessName": "Eldoret Central Chemist",
            "businessType": "Pharmacy & Chemist",
            "branches": "2",
            "message": "Interested in POS with barcode scanner support.",
            "inquiryType": "demo"
        }
        res = self.client.post("/api/v1/inquiries/", payload, format="json")
        self.assertEqual(res.status_code, 201)
        from api.models import Inquiry
        self.assertTrue(Inquiry.objects.filter(email="kiprono@eldoretchemists.co.ke").exists())


class ProductBatchExpiryTestCase(TestCase):
    def setUp(self):
        from rest_framework.test import APIClient
        from django.utils import timezone
        import datetime
        from api.models import Tenant, User, Membership, Product, ProductBatch

        self.client = APIClient()
        self.tenant = Tenant.objects.create(
            name="FreshMart",
            status="active",
            is_active=True,
            raw_settings={"expiryWarningDays": 14},
        )
        self.user = User.objects.create_user(
            username="freshowner",
            email="owner@freshmart.test",
            password="Password123!",
        )
        Membership.objects.create(user=self.user, tenant=self.tenant, role="owner")
        self.client.force_authenticate(user=self.user)
        self.client.credentials(HTTP_X_TENANT_ID=self.tenant.id)

        today = timezone.now().date()
        self.soon_date = today + datetime.timedelta(days=5)
        self.later_date = today + datetime.timedelta(days=60)

        self.milk = Product.objects.create(
            tenant=self.tenant,
            name="Fresh Milk 500ml",
            selling_price=70,
            current_stock=15,
        )
        self.batch_soon = ProductBatch.objects.create(
            tenant=self.tenant,
            product=self.milk,
            batch_number="BAT-SOON",
            expiry_date=self.soon_date,
            quantity_initial=5,
            quantity_remaining=5,
        )
        self.batch_later = ProductBatch.objects.create(
            tenant=self.tenant,
            product=self.milk,
            batch_number="BAT-LATER",
            expiry_date=self.later_date,
            quantity_initial=10,
            quantity_remaining=10,
        )

    def test_fefo_deduction_and_expiry_summary_clears_when_sold(self):
        # 1. Before sale, expiry summary flags only BAT-SOON
        res = self.client.get("/api/v1/batches/expiry-summary/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["expiringSoonCount"], 1)
        self.assertEqual(res.data["totalAffectedUnits"], 5)

        # 2. Trigger notifications and ensure deduplication
        from api.notifications import trigger_expiry_notifications
        from api.models import Notification
        created_first = trigger_expiry_notifications(self.tenant)
        self.assertEqual(len(created_first), 1)
        created_second = trigger_expiry_notifications(self.tenant)
        self.assertEqual(len(created_second), 0)
        self.assertEqual(Notification.objects.filter(tenant=self.tenant, type="expiry").count(), 1)

        # 3. Sell 7 units: should deplete BAT-SOON (5) and take 2 from BAT-LATER (leaving 8)
        sale_res = self.client.post(
            "/api/v1/sales/",
            {
                "items": [
                    {
                        "productId": self.milk.id,
                        "productName": self.milk.name,
                        "quantity": 7,
                        "unitPrice": 70,
                    }
                ],
                "totalAmount": 490,
                "paidAmount": 490,
                "paymentMethod": "cash",
            },
            format="json",
        )
        self.assertEqual(sale_res.status_code, 201)

        self.batch_soon.refresh_from_db()
        self.batch_later.refresh_from_db()
        self.milk.refresh_from_db()
        self.assertEqual(self.batch_soon.quantity_remaining, 0)
        self.assertEqual(self.batch_later.quantity_remaining, 8)
        self.assertEqual(self.milk.current_stock, 8)

        # 4. Expiry summary should now be clear because expiring batch is sold out
        res_after = self.client.get("/api/v1/batches/expiry-summary/")
        self.assertEqual(res_after.status_code, 200)
        self.assertEqual(res_after.data["expiringSoonCount"], 0)
        self.assertEqual(res_after.data["totalAffectedUnits"], 0)

    def test_remote_scanner_session_flow(self):
        from rest_framework.test import APIClient
        # 1. Desktop POS creates pairing session
        create_res = self.client.post("/api/v1/scanner-sessions/", {}, format="json")
        self.assertEqual(create_res.status_code, 201)
        session_id = create_res.data["id"]

        # 2. Phone (unauthenticated, authorized by session token) scans a barcode
        phone_client = APIClient()
        self.milk.barcode = "616110999888"
        self.milk.save()
        scan_res = phone_client.post(
            f"/api/v1/scanner-sessions/{session_id}/scan/",
            {"code": "616110999888"},
            format="json",
        )
        self.assertEqual(scan_res.status_code, 201)
        self.assertTrue(scan_res.data["matched"])
        self.assertEqual(scan_res.data["productName"], "Fresh Milk 500ml")

        # 3. Desktop POS polls events since=0 and receives the scanned barcode
        events_res = self.client.get(f"/api/v1/scanner-sessions/{session_id}/events/?since=0")
        self.assertEqual(events_res.status_code, 200)
        self.assertEqual(len(events_res.data["events"]), 1)
        self.assertEqual(events_res.data["events"][0]["code"], "616110999888")
        last_id = events_res.data["lastId"]

        # 4. Subsequent poll with since=last_id returns empty
        events_res_2 = self.client.get(f"/api/v1/scanner-sessions/{session_id}/events/?since={last_id}")
        self.assertEqual(len(events_res_2.data["events"]), 0)




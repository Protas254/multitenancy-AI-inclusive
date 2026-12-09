from django.db import models
from django.contrib.auth.models import AbstractUser, BaseUserManager
import uuid

def gen_usr_id():
    return f"usr-{uuid.uuid4().hex[:10]}"

def gen_mem_id():
    return f"mem-{uuid.uuid4().hex[:10]}"

def gen_cat_id():
    return f"cat-{uuid.uuid4().hex[:10]}"

def gen_sup_id():
    return f"sup-{uuid.uuid4().hex[:10]}"

def gen_prod_id():
    return f"prod-{uuid.uuid4().hex[:10]}"

def gen_cust_id():
    return f"cust-{uuid.uuid4().hex[:10]}"

def gen_sale_id():
    return f"sale-{uuid.uuid4().hex[:10]}"

def gen_item_id():
    return f"item-{uuid.uuid4().hex[:10]}"

def gen_exp_id():
    return f"exp-{uuid.uuid4().hex[:10]}"

def gen_stf_id():
    return f"stf-{uuid.uuid4().hex[:10]}"

def gen_pay_id():
    return f"pay-{uuid.uuid4().hex[:10]}"

def gen_tgt_id():
    return f"tgt-{uuid.uuid4().hex[:10]}"

def gen_notif_id():
    return f"notif-{uuid.uuid4().hex[:10]}"

def gen_tenant_id():
    return f"tenant-{uuid.uuid4().hex[:8]}"

class Tenant(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_tenant_id)
    name = models.CharField(max_length=255)
    slug = models.SlugField(max_length=255, unique=True, blank=True)
    domain = models.CharField(max_length=255, blank=True, null=True)
    business_type = models.CharField(max_length=100, default="Retail Supermarket")
    phone = models.CharField(max_length=50, blank=True)
    email = models.EmailField(blank=True)
    address = models.TextField(blank=True)
    vat_rate = models.DecimalField(max_digits=5, decimal_places=2, default=16.0)
    plan = models.CharField(max_length=50, default="trial")
    currency = models.CharField(max_length=10, default="KES")
    status = models.CharField(max_length=20, default="trial")
    is_active = models.BooleanField(default=True)
    receipt_header = models.TextField(blank=True, default="")
    receipt_footer = models.TextField(blank=True, default="")
    tax_number = models.CharField(max_length=100, blank=True, default="")
    raw_settings = models.JSONField(default=dict, blank=True)
    trial_ends_at = models.DateTimeField(null=True, blank=True)
    subscription_ends_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        import datetime
        from django.utils import timezone
        if not self.id:
            self.id = gen_tenant_id()
        if not self.slug:
            from django.utils.text import slugify
            base_slug = slugify(self.name) or "business"
            self.slug = f"{base_slug}-{uuid.uuid4().hex[:6]}"
        if (self.plan == "trial" or self.status == "trial") and not self.trial_ends_at:
            self.trial_ends_at = timezone.now() + datetime.timedelta(days=14)

        # Synchronize is_active <-> status, but respect explicit admin re-activations:
        # If admin sets is_active=True while status is still "expired"/"pending", treat it
        # as a manual re-activation — promote status to "active" so the account is unblocked.
        if self.is_active and self.status in ("expired", "pending", "inactive", "suspended"):
            self.status = "active"
        elif self.status in ("active", "trial"):
            self.is_active = True
        elif self.status in ("pending", "inactive", "suspended", "expired"):
            self.is_active = False

        super().save(*args, **kwargs)

    @property
    def is_trial_expired(self):
        from django.utils import timezone
        # If admin has re-activated the account (status=active, is_active=True),
        # never consider it expired regardless of trial_ends_at.
        if self.status == "active" and self.is_active:
            return False
        if (self.status == "trial" or self.plan == "trial") and self.trial_ends_at:
            return self.trial_ends_at < timezone.now()
        return False

    @property
    def is_subscription_expired(self):
        from django.utils import timezone
        if self.plan in ("growth", "enterprise") and self.subscription_ends_at:
            return self.subscription_ends_at < timezone.now()
        return False

    @property
    def is_access_blocked(self):
        """True if any reason causes access to be blocked."""
        return self.is_trial_expired or self.is_subscription_expired or not self.is_active

    @property
    def days_remaining_in_trial(self):
        from django.utils import timezone
        if self.status == "active" or self.plan != "trial":
            return None
        if self.trial_ends_at:
            diff = (self.trial_ends_at - timezone.now()).total_seconds()
            if diff <= 0:
                return 0
            return int(diff // 86400) + 1
        return None

    def __str__(self):
        return f"{self.name} ({self.id})"


def gen_branch_id():
    return f"br-{uuid.uuid4().hex[:8]}"


class Branch(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_branch_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="branches")
    name = models.CharField(max_length=255)
    location = models.CharField(max_length=255, blank=True, default="")
    address = models.TextField(blank=True, default="")
    phone = models.CharField(max_length=50, blank=True, default="")
    is_main = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_main", "created_at"]

    def save(self, *args, **kwargs):
        if not self.id:
            self.id = gen_branch_id()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.tenant.name})"

class UserManager(BaseUserManager):
    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("The Email field must be set")
        email = self.normalize_email(email)
        extra_fields.setdefault("username", email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        if extra_fields.get("username") is None or extra_fields.get("username") == email:
            extra_fields["username"] = extra_fields.get("name") or "Protas"
        return self.create_user(email, password, **extra_fields)

class User(AbstractUser):
    id = models.CharField(max_length=64, primary_key=True, default=gen_usr_id)
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=255, blank=True)
    phone = models.CharField(max_length=50, blank=True)
    avatar = models.URLField(blank=True, null=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["username"]

    objects = UserManager()

    def __str__(self):
        return f"{self.name or self.email} ({self.email})"

class Membership(models.Model):
    ROLE_CHOICES = [
        ("owner", "Owner"),
        ("admin", "Admin"),
        ("manager", "Manager"),
        ("cashier", "Cashier"),
        ("salesperson", "Salesperson"),
        ("storekeeper", "Storekeeper"),
        ("accountant", "Accountant"),
        ("staff", "Staff"),
    ]
    id = models.CharField(max_length=64, primary_key=True, default=gen_mem_id)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="memberships")
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="memberships")
    role = models.CharField(max_length=30, choices=ROLE_CHOICES, default="owner")
    designation = models.CharField(max_length=100, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("user", "tenant")

class Category(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_cat_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="categories")
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    icon = models.CharField(max_length=50, blank=True)

    def __str__(self):
        return f"{self.name} - {self.tenant_id}"

class Supplier(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_sup_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="suppliers")
    name = models.CharField(max_length=255)
    contact_person = models.CharField(max_length=255, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=50, blank=True)
    address = models.TextField(blank=True)
    category = models.CharField(max_length=100, blank=True)

    def __str__(self):
        return f"{self.name} ({self.tenant_id})"

class Product(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_prod_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="products")
    name = models.CharField(max_length=255)
    sku = models.CharField(max_length=100, blank=True)
    barcode = models.CharField(max_length=100, blank=True, null=True)
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, blank=True)
    supplier = models.ForeignKey(Supplier, on_delete=models.SET_NULL, null=True, blank=True)
    buying_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    selling_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    current_stock = models.IntegerField(default=0)
    min_stock_level = models.IntegerField(default=5)
    is_active = models.BooleanField(default=True)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if not self.sku:
            import uuid
            self.sku = f"SKU-{uuid.uuid4().hex[:8].upper()}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} [{self.sku}]"

class Customer(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_cust_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="customers")
    name = models.CharField(max_length=255)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=50, blank=True)
    address = models.TextField(blank=True)
    credit_limit = models.DecimalField(max_digits=14, decimal_places=2, default=50000)
    total_purchases = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    loyalty_points = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} ({self.tenant_id})"

class Sale(models.Model):
    PAYMENT_STATUS_CHOICES = [
        ("paid", "Paid"),
        ("partial", "Partial"),
        ("unpaid", "Unpaid"),
    ]
    PAYMENT_METHOD_CHOICES = [
        ("mpesa", "M-PESA"),
        ("cash", "Cash"),
        ("card", "Card"),
        ("credit", "Credit"),
    ]
    id = models.CharField(max_length=64, primary_key=True, default=gen_sale_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="sales")
    invoice_number = models.CharField(max_length=100)
    customer = models.ForeignKey(Customer, on_delete=models.SET_NULL, null=True, blank=True)
    customer_name = models.CharField(max_length=255, blank=True)
    cashier = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    cashier_name = models.CharField(max_length=255, blank=True)
    total_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    paid_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    payment_status = models.CharField(max_length=20, choices=PAYMENT_STATUS_CHOICES, default="paid")
    payment_method = models.CharField(max_length=20, choices=PAYMENT_METHOD_CHOICES, default="mpesa")
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.invoice_number} - {self.total_amount}"

class SaleItem(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_item_id)
    sale = models.ForeignKey(Sale, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True)
    product_name = models.CharField(max_length=255)
    quantity = models.IntegerField(default=1)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    def __str__(self):
        return f"{self.product_name} x {self.quantity}"

class Expense(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_exp_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="expenses")
    title = models.CharField(max_length=255)
    amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    category = models.CharField(max_length=100)
    date = models.DateField()
    recorded_by = models.CharField(max_length=255, blank=True)
    notes = models.TextField(blank=True)

    def __str__(self):
        return f"{self.title} ({self.amount})"

class StaffMember(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_stf_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="staff")
    name = models.CharField(max_length=255)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=50, blank=True)
    role = models.CharField(max_length=50, default="Cashier")
    monthly_salary = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    status = models.CharField(max_length=20, default="active")

    def __str__(self):
        return f"{self.name} - {self.role}"

class PayrollRecord(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_pay_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="payrolls")
    staff = models.ForeignKey(StaffMember, on_delete=models.CASCADE, related_name="payrolls")
    month = models.CharField(max_length=50)
    base_salary = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    bonus = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    deductions = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    net_salary = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    status = models.CharField(max_length=20, default="paid")
    payment_date = models.DateField(blank=True, null=True)

class Target(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_tgt_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="targets")
    title = models.CharField(max_length=255)
    type = models.CharField(max_length=50, default="business")
    assigned_to_staff = models.ForeignKey("StaffMember", on_delete=models.SET_NULL, null=True, blank=True, related_name="targets")
    target_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    current_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    period = models.CharField(max_length=50, default="Monthly")
    start_date = models.DateField()
    end_date = models.DateField()
    status = models.CharField(max_length=50, default="active")

class Notification(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_notif_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=255)
    message = models.TextField()
    type = models.CharField(max_length=50, default="info")
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


def gen_rec_id():
    return f"rec-{uuid.uuid4().hex[:10]}"


class DailyReconciliation(models.Model):
    STATUS_CHOICES = [
        ("reconciled", "Reconciled"),
        ("discrepancy", "Discrepancy"),
        ("pending", "Pending"),
    ]
    id = models.CharField(max_length=64, primary_key=True, default=gen_rec_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="reconciliations")
    date = models.DateField()
    opening_float = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    cash_sales = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    cash_expenses = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    expected_cash = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    actual_cash = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    cash_discrepancy = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    mpesa_expected = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    mpesa_actual = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    mpesa_discrepancy = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    card_expected = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    card_actual = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    card_discrepancy = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total_collected = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
    reconciled_by = models.CharField(max_length=255, blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-date"]
        unique_together = [("tenant", "date")]


def gen_cacc_id():
    return f"cacc-{uuid.uuid4().hex[:10]}"

def gen_cpay_id():
    return f"cpay-{uuid.uuid4().hex[:10]}"

def gen_mov_id():
    return f"mov-{uuid.uuid4().hex[:10]}"

def gen_inv_id():
    return f"inv-{uuid.uuid4().hex[:10]}"

def gen_po_id():
    return f"po-{uuid.uuid4().hex[:10]}"

def gen_rew_id():
    return f"rew-{uuid.uuid4().hex[:10]}"

def gen_ltx_id():
    return f"ltx-{uuid.uuid4().hex[:10]}"

def gen_plan_id():
    return f"plan-{uuid.uuid4().hex[:10]}"

def gen_inq_id():
    return f"inq-{uuid.uuid4().hex[:10]}"


class CreditAccount(models.Model):
    STATUS_CHOICES = [
        ("current", "Current"),
        ("due_soon", "Due Soon"),
        ("overdue", "Overdue"),
        ("cleared", "Cleared"),
    ]
    ENTITY_TYPE_CHOICES = [
        ("customer", "Customer"),
        ("supplier", "Supplier"),
    ]
    id = models.CharField(max_length=64, primary_key=True, default=gen_cacc_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="credit_accounts")
    entity_type = models.CharField(max_length=20, choices=ENTITY_TYPE_CHOICES, default="customer")
    entity_id = models.CharField(max_length=64, blank=True)
    entity_name = models.CharField(max_length=255)
    entity_phone = models.CharField(max_length=50, blank=True)
    reference_doc_id = models.CharField(max_length=100, blank=True)
    reference_doc_type = models.CharField(max_length=20, default="sale")
    total_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    paid_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    balance_due = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    due_date = models.DateField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="current")
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.entity_name} - Due: {self.balance_due}"


class CreditPayment(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_cpay_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="credit_payments")
    credit_account = models.ForeignKey(CreditAccount, on_delete=models.CASCADE, related_name="payments")
    entity_type = models.CharField(max_length=20, default="customer")
    entity_name = models.CharField(max_length=255, blank=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    payment_method = models.CharField(max_length=50, default="cash")
    reference_code = models.CharField(max_length=100, blank=True)
    date = models.DateTimeField(auto_now_add=True)
    recorded_by = models.CharField(max_length=255, blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-date"]

    def __str__(self):
        return f"Payment {self.amount} for {self.entity_name}"


class StockMovement(models.Model):
    TYPE_CHOICES = [
        ("purchase", "Purchase"),
        ("sale", "Sale"),
        ("adjustment_increase", "Adjustment (Increase)"),
        ("adjustment_decrease", "Adjustment (Decrease)"),
        ("transfer", "Transfer"),
    ]
    id = models.CharField(max_length=64, primary_key=True, default=gen_mov_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="stock_movements")
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True, related_name="movements")
    product_name = models.CharField(max_length=255)
    type = models.CharField(max_length=50, choices=TYPE_CHOICES, default="adjustment_increase")
    quantity = models.IntegerField(default=0)
    previous_stock = models.IntegerField(default=0)
    new_stock = models.IntegerField(default=0)
    reference_id = models.CharField(max_length=100, blank=True)
    reason = models.CharField(max_length=255, blank=True)
    staff_name = models.CharField(max_length=255, blank=True)
    date = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date"]

    def __str__(self):
        return f"{self.product_name} ({self.type}): {self.quantity}"


class Invoice(models.Model):
    STATUS_CHOICES = [
        ("draft", "Draft"),
        ("sent", "Sent"),
        ("partially_paid", "Partially Paid"),
        ("paid", "Paid"),
        ("overdue", "Overdue"),
        ("cancelled", "Cancelled"),
    ]
    id = models.CharField(max_length=64, primary_key=True, default=gen_inv_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="invoices")
    invoice_number = models.CharField(max_length=100)
    customer = models.ForeignKey(Customer, on_delete=models.SET_NULL, null=True, blank=True, related_name="invoices")
    customer_name = models.CharField(max_length=255)
    customer_email = models.EmailField(blank=True)
    customer_phone = models.CharField(max_length=50, blank=True)
    customer_address = models.TextField(blank=True)
    issue_date = models.DateField()
    due_date = models.DateField()
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    discount_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    total_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    amount_paid = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    balance_due = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="sent")
    notes = models.TextField(blank=True)
    terms = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.invoice_number} - {self.customer_name}"


class InvoiceItem(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_item_id)
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True)
    description = models.CharField(max_length=255)
    quantity = models.IntegerField(default=1)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=16)
    amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    def __str__(self):
        return f"{self.description} ({self.amount})"


class Purchase(models.Model):
    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("received", "Received"),
        ("partially_received", "Partially Received"),
        ("canceled", "Canceled"),
    ]
    PAYMENT_STATUS_CHOICES = [
        ("unpaid", "Unpaid"),
        ("partially_paid", "Partially Paid"),
        ("paid", "Paid"),
    ]
    id = models.CharField(max_length=64, primary_key=True, default=gen_po_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="purchases")
    purchase_number = models.CharField(max_length=100)
    supplier = models.ForeignKey(Supplier, on_delete=models.SET_NULL, null=True, blank=True, related_name="purchases")
    supplier_name = models.CharField(max_length=255)
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    tax = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    shipping = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    total_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    amount_paid = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    balance = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
    payment_status = models.CharField(max_length=20, choices=PAYMENT_STATUS_CHOICES, default="unpaid")
    date = models.DateField()
    expected_delivery_date = models.DateField(null=True, blank=True)
    received_date = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.purchase_number} - {self.supplier_name}"


class PurchaseItem(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_item_id)
    purchase = models.ForeignKey(Purchase, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True)
    product_name = models.CharField(max_length=255)
    sku = models.CharField(max_length=100, blank=True)
    quantity_ordered = models.IntegerField(default=1)
    quantity_received = models.IntegerField(default=0)
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    def __str__(self):
        return f"{self.product_name} x {self.quantity_ordered}"


class LoyaltyReward(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_rew_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="loyalty_rewards")
    title = models.CharField(max_length=255)
    points_required = models.IntegerField(default=100)
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["points_required"]

    def __str__(self):
        return f"{self.title} ({self.points_required} pts)"


class LoyaltyTransaction(models.Model):
    TYPE_CHOICES = [
        ("earned", "Earned"),
        ("redeemed", "Redeemed"),
        ("adjusted", "Adjusted"),
    ]
    id = models.CharField(max_length=64, primary_key=True, default=gen_ltx_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="loyalty_transactions")
    customer = models.ForeignKey(Customer, on_delete=models.SET_NULL, null=True, blank=True, related_name="loyalty_transactions")
    customer_name = models.CharField(max_length=255)
    type = models.CharField(max_length=20, choices=TYPE_CHOICES, default="earned")
    points = models.IntegerField(default=0)
    sale = models.ForeignKey(Sale, on_delete=models.SET_NULL, null=True, blank=True)
    description = models.CharField(max_length=255, blank=True)
    date = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date"]

    def __str__(self):
        return f"{self.customer_name} {self.type} {self.points} pts"


class SaaSPlan(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=gen_plan_id)
    slug = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=100)
    price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    billing_period = models.CharField(max_length=20, default="monthly")
    description = models.TextField(blank=True)
    features = models.JSONField(default=list)
    max_staff = models.IntegerField(default=5)
    max_products = models.IntegerField(default=500)
    max_invoices_per_month = models.IntegerField(default=100)
    max_branches = models.IntegerField(default=1)
    is_popular = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return f"{self.name} ({self.price} KES)"


class Inquiry(models.Model):
    INQUIRY_TYPE_CHOICES = [
        ("demo", "Book Demo"),
        ("contact", "General Contact"),
    ]
    id = models.CharField(max_length=64, primary_key=True, default=gen_inq_id)
    name = models.CharField(max_length=255)
    email = models.EmailField()
    phone = models.CharField(max_length=50)
    business_name = models.CharField(max_length=255, blank=True)
    business_type = models.CharField(max_length=100, blank=True)
    branches = models.CharField(max_length=50, blank=True)
    message = models.TextField(blank=True)
    inquiry_type = models.CharField(max_length=20, choices=INQUIRY_TYPE_CHOICES, default="contact")
    is_resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "Inquiries & Leads"

    def __str__(self):
        return f"{self.name} - {self.business_name or self.email} ({self.inquiry_type})"


def gen_batch_id():
    return f"bat-{uuid.uuid4().hex[:10]}"


class ProductBatch(models.Model):
    """
    Optional batch/lot record for tracking expiry dates on perishable inventory.
    Products without expiry tracking do not need any ProductBatch rows.
    """
    id = models.CharField(max_length=64, primary_key=True, default=gen_batch_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="product_batches")
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="batches")
    purchase = models.ForeignKey(Purchase, on_delete=models.SET_NULL, null=True, blank=True, related_name="batches")
    batch_number = models.CharField(max_length=100, blank=True)
    expiry_date = models.DateField()
    quantity_initial = models.IntegerField(default=0)
    quantity_remaining = models.IntegerField(default=0)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["expiry_date", "created_at"]

    def save(self, *args, **kwargs):
        if not self.batch_number:
            self.batch_number = f"BAT-{self.expiry_date.strftime('%y%m%d')}-{uuid.uuid4().hex[:4].upper()}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.product.name} [{self.batch_number}] exp {self.expiry_date} ({self.quantity_remaining} left)"


def gen_scan_session_id():
    return f"scan-{uuid.uuid4().hex[:16]}"


class ScannerSession(models.Model):
    """
    Short-lived pairing session allowing a mobile phone to stream scanned
    barcodes into a desktop POS cart.
    """
    id = models.CharField(max_length=64, primary_key=True, default=gen_scan_session_id)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="scanner_sessions")
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()

    def save(self, *args, **kwargs):
        if not self.expires_at:
            from django.utils import timezone
            import datetime
            self.expires_at = timezone.now() + datetime.timedelta(hours=12)
        super().save(*args, **kwargs)


class ScannerScanEvent(models.Model):
    session = models.ForeignKey(ScannerSession, on_delete=models.CASCADE, related_name="events")
    code = models.CharField(max_length=120)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]




from django.contrib import admin
from django.utils.html import format_html
from django.urls import path, reverse
from django.shortcuts import redirect
from django.http import HttpResponse
from django.utils import timezone
from django.middleware.csrf import get_token
from django.db.models import Sum
import datetime
from .models import (
    Tenant, Branch, User, Membership, Category, Supplier, Product, Customer,
    Sale, SaleItem, Expense, StaffMember, PayrollRecord, Target, Notification,
    Inquiry
)

class BranchInline(admin.TabularInline):
    model = Branch
    extra = 0
    fields = ("name", "location", "phone", "is_main", "is_active")
    show_change_link = True

class MembershipInline(admin.TabularInline):
    model = Membership
    extra = 0
    fields = ("user", "role", "designation", "created_at")
    readonly_fields = ("created_at",)
    show_change_link = True

class CategoryInline(admin.TabularInline):
    model = Category
    extra = 0
    fields = ("name", "icon", "description")
    show_change_link = True

class StaffMemberInline(admin.TabularInline):
    model = StaffMember
    extra = 0
    fields = ("name", "role", "phone", "monthly_salary", "status")
    show_change_link = True

class ProductInline(admin.TabularInline):
    model = Product
    extra = 0
    fields = ("name", "sku", "buying_price", "selling_price", "current_stock", "is_active")
    show_change_link = True
    classes = ("collapse",)

class TenantScopedModelAdmin(admin.ModelAdmin):
    """Base Admin for models scoped to a Tenant with horizontal top navigation."""
    change_list_template = "admin/api/tenant_scoped_change_list.html"

    def get_tenant_id_from_request(self, request):
        return (
            request.GET.get("tenant__id__exact")
            or request.GET.get("tenant_id")
            or request.GET.get("tenant")
        )

    def changelist_view(self, request, extra_context=None):
        extra_context = extra_context or {}
        tenant_id = self.get_tenant_id_from_request(request)
        if tenant_id:
            tenant = Tenant.objects.filter(pk=tenant_id).first()
            if tenant:
                extra_context["current_tenant"] = tenant
                extra_context["active_tenant_section"] = self.model._meta.model_name
        return super().changelist_view(request, extra_context=extra_context)

    def changeform_view(self, request, object_id=None, form_url='', extra_context=None):
        extra_context = extra_context or {}
        tenant = None
        if object_id:
            obj = self.get_object(request, object_id)
            if obj and hasattr(obj, "tenant"):
                tenant = obj.tenant
        if not tenant:
            tenant_id = self.get_tenant_id_from_request(request)
            if tenant_id:
                tenant = Tenant.objects.filter(pk=tenant_id).first()
        if tenant:
            extra_context["current_tenant"] = tenant
            extra_context["active_tenant_section"] = self.model._meta.model_name
        return super().changeform_view(request, object_id, form_url, extra_context=extra_context)

    def get_changeform_initial_data(self, request):
        initial = super().get_changeform_initial_data(request)
        tenant_id = self.get_tenant_id_from_request(request)
        if tenant_id:
            initial["tenant"] = tenant_id
        return initial

@admin.register(Tenant)
class TenantAdmin(admin.ModelAdmin):
    # ── List view columns (horizontal, matching the layout requested) ──────
    list_display = (
        "name",
        "business_type",
        "plan",
        "status_badge",
        "approval_action",
        "is_active",
        "city_display",
        "phone",
        "customers_count",
        "created_at",
    )
    list_display_links = ("name",)
    list_editable = ("is_active",)  # Simple checkbox editable directly in table rows!
    search_fields = ("name", "slug", "id", "domain", "email", "phone", "address")
    list_filter = ("is_active", "status", "plan", "currency", "business_type")
    readonly_fields = ("id", "created_at")
    inlines = [BranchInline, MembershipInline, CategoryInline, StaffMemberInline, ProductInline]
    actions = ["activate_businesses", "upgrade_to_growth", "upgrade_to_enterprise", "deactivate_businesses"]

    def status_badge(self, obj):
        if obj.status == "expired" or obj.is_trial_expired or obj.is_subscription_expired:
            return format_html(
                '<span style="background:#fee2e2; color:#b91c1c; padding:3px 8px; border-radius:12px; font-weight:700; font-size:11px; display:inline-flex; align-items:center; gap:4px;">'
                '⌛ Expired</span>'
            )
        elif obj.is_active and obj.status == "active":
            return format_html(
                '<span style="background:#dcfce7; color:#15803d; padding:3px 8px; border-radius:12px; font-weight:700; font-size:11px; display:inline-flex; align-items:center; gap:4px;">'
                '● Active</span>'
            )
        elif obj.status == "trial" and obj.is_active:
            return format_html(
                '<span style="background:#eff6ff; color:#1d4ed8; padding:3px 8px; border-radius:12px; font-weight:700; font-size:11px; display:inline-flex; align-items:center; gap:4px;">'
                '★ Trial</span>'
            )
        elif obj.status == "pending":
            return format_html(
                '<span style="background:#fef3c7; color:#b45309; padding:3px 8px; border-radius:12px; font-weight:700; font-size:11px; display:inline-flex; align-items:center; gap:4px;">'
                '⏳ Pending Approval</span>'
            )
        else:
            return format_html(
                '<span style="background:#f1f5f9; color:#475569; padding:3px 8px; border-radius:12px; font-weight:700; font-size:11px; display:inline-flex; align-items:center; gap:4px;">'
                '⊘ {}</span>',
                obj.status.capitalize() if obj.status else "Inactive"
            )
    status_badge.short_description = "Status"

    def approval_action(self, obj):
        is_expired_now = obj.status == "expired" or obj.is_trial_expired or obj.is_subscription_expired
        if obj.status == "pending":
            url = reverse("admin:api_tenant_approve", args=[obj.id])
            return format_html(
                '<a class="button" href="{}" style="background:#16a34a; color:#ffffff !important; padding:4px 10px; border-radius:6px; font-size:11px; font-weight:700; text-decoration:none; display:inline-block; white-space:nowrap;">'
                '✔ Approve &amp; Activate</a>',
                url
            )
        elif is_expired_now or not obj.is_active:
            upgrade_url = reverse("admin:api_tenant_upgrade", args=[obj.id])
            return format_html(
                '<a class="button" href="{}" style="background:#2563eb; color:#ffffff !important; padding:4px 10px; border-radius:6px; font-size:11px; font-weight:700; text-decoration:none; display:inline-block; white-space:nowrap;">'
                '🚀 Upgrade / Reactivate</a>',
                upgrade_url
            )
        else:
            upgrade_url = reverse("admin:api_tenant_upgrade", args=[obj.id])
            deact_url = reverse("admin:api_tenant_deactivate", args=[obj.id])
            return format_html(
                '<span style="display:inline-flex; gap:4px;">'
                '<a class="button" href="{}" style="background:#2563eb; color:#ffffff !important; padding:4px 8px; border-radius:6px; font-size:10px; font-weight:700; text-decoration:none; white-space:nowrap;">🚀 Upgrade</a>'
                '<a class="button" href="{}" style="background:#64748b; color:#ffffff !important; padding:4px 8px; border-radius:6px; font-size:10px; font-weight:600; text-decoration:none; white-space:nowrap;">✘ Deactivate</a>'
                '</span>',
                upgrade_url, deact_url
            )
    approval_action.short_description = "Approval / Plan Action"

    def get_urls(self):
        urls = super().get_urls()
        custom_urls = [
            path('<str:tenant_id>/approve/', self.admin_site.admin_view(self.approve_tenant_view), name='api_tenant_approve'),
            path('<str:tenant_id>/upgrade/', self.admin_site.admin_view(self.upgrade_tenant_view), name='api_tenant_upgrade'),
            path('<str:tenant_id>/deactivate/', self.admin_site.admin_view(self.deactivate_tenant_view), name='api_tenant_deactivate'),
        ]
        return custom_urls + urls

    def approve_tenant_view(self, request, tenant_id):
        """Approve a brand-new registration (usually 14-day free trial)."""
        tenant = Tenant.objects.filter(pk=tenant_id).first()
        if tenant:
            if (tenant.plan or "trial") == "trial":
                tenant.status = "trial"
                tenant.is_active = True
                if not tenant.trial_ends_at or tenant.trial_ends_at < timezone.now():
                    tenant.trial_ends_at = timezone.now() + datetime.timedelta(days=14)
            else:
                tenant.status = "active"
                tenant.is_active = True
                tenant.trial_ends_at = None
                if not tenant.subscription_ends_at:
                    tenant.subscription_ends_at = timezone.now() + datetime.timedelta(days=30)
            tenant.save()
            try:
                from .emails import send_account_approved_email
                send_account_approved_email(tenant)
            except Exception:
                pass
            self.message_user(request, f"Tenant '{tenant.name}' has been approved and activated on the {tenant.plan.capitalize()} plan. Confirmation email dispatched.")
        return redirect(reverse("admin:api_tenant_changelist"))

    def upgrade_tenant_view(self, request, tenant_id):
        """Intermediate admin page allowing admin to choose package and duration when upgrading/reactivating."""
        tenant = Tenant.objects.filter(pk=tenant_id).first()
        if not tenant:
            return redirect(reverse("admin:api_tenant_changelist"))

        if request.method == "POST":
            selected_plan = request.POST.get("plan", "growth")
            duration_days = int(request.POST.get("duration_days", "30"))

            tenant.plan = selected_plan
            if selected_plan == "trial":
                tenant.status = "trial"
                tenant.is_active = True
                tenant.trial_ends_at = timezone.now() + datetime.timedelta(days=duration_days if duration_days > 0 else 14)
                tenant.subscription_ends_at = None
                tenant.save()
                try:
                    from .emails import send_account_approved_email
                    send_account_approved_email(tenant)
                except Exception:
                    pass
                self.message_user(request, f"Tenant '{tenant.name}' activated on 14-Day Free Trial.")
            else:
                tenant.status = "active"
                tenant.is_active = True
                tenant.trial_ends_at = None
                tenant.subscription_ends_at = (
                    timezone.now() + datetime.timedelta(days=duration_days)
                    if duration_days > 0
                    else None
                )
                tenant.save()
                try:
                    from .emails import send_subscription_upgraded_email
                    send_subscription_upgraded_email(tenant)
                except Exception:
                    pass
                self.message_user(
                    request,
                    f"Tenant '{tenant.name}' upgraded & activated on {selected_plan.capitalize()} Plan! Payment confirmation email sent."
                )
            return redirect(reverse("admin:api_tenant_changelist"))

        csrf_token = get_token(request)
        changelist_url = reverse("admin:api_tenant_changelist")
        html = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <title>Upgrade / Reactivate {tenant.name}</title>
            <style>
                body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8fafc; padding: 40px 20px; color: #0f172a; }}
                .card {{ max-width: 520px; margin: 0 auto; background: #fff; border-radius: 14px; border: 1px solid #e2e8f0; box-shadow: 0 10px 25px rgba(0,0,0,0.06); overflow: hidden; }}
                .hdr {{ background: #0f172a; color: #fff; padding: 20px 24px; }}
                .hdr h2 {{ margin: 0; font-size: 18px; }}
                .hdr p {{ margin: 4px 0 0; font-size: 12px; color: #94a3b8; }}
                .body {{ padding: 24px; }}
                .field {{ margin-bottom: 18px; }}
                label {{ display: block; font-size: 12px; font-weight: 700; text-transform: uppercase; color: #475569; margin-bottom: 6px; }}
                select {{ width: 100%; padding: 10px 12px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 14px; background: #fff; }}
                .info {{ background: #f1f5f9; border-radius: 8px; padding: 12px; font-size: 12px; color: #334155; margin-bottom: 18px; }}
                .actions {{ display: flex; gap: 10px; margin-top: 20px; }}
                .btn {{ flex: 1; padding: 11px 16px; border-radius: 8px; font-weight: 700; font-size: 13px; border: none; cursor: pointer; text-align: center; text-decoration: none; }}
                .btn-primary {{ background: #2563eb; color: #fff; }}
                .btn-cancel {{ background: #e2e8f0; color: #334155; }}
            </style>
        </head>
        <body>
            <div class="card">
                <div class="hdr">
                    <h2>🚀 Upgrade / Reactivate Business</h2>
                    <p>{tenant.name} ({tenant.id})</p>
                </div>
                <form method="post" class="body">
                    <input type="hidden" name="csrfmiddlewaretoken" value="{csrf_token}" />
                    <div class="info">
                        <strong>Current Plan:</strong> {(tenant.plan or 'trial').capitalize()} &nbsp;|&nbsp;
                        <strong>Status:</strong> {(tenant.status or '—').capitalize()} &nbsp;|&nbsp;
                        <strong>Owner Email:</strong> {tenant.email or 'N/A'}
                    </div>
                    <div class="field">
                        <label for="plan">Select Package / Plan (based on user payment)</label>
                        <select name="plan" id="plan">
                            <option value="growth" {'selected' if tenant.plan == 'growth' else ''}>🚀 Growth Plan — KES 1,500 / month (Up to 2 Branches, Loyalty)</option>
                            <option value="enterprise" {'selected' if tenant.plan == 'enterprise' else ''}>🏢 Enterprise Plan — KES 3,000 / month (Unlimited Branches, Payroll, All Features)</option>
                            <option value="trial">★ 14-Day Free Trial (Reset Trial)</option>
                        </select>
                    </div>
                    <div class="field">
                        <label for="duration_days">Subscription Validity Period</label>
                        <select name="duration_days" id="duration_days">
                            <option value="30" selected>30 Days (1 Month)</option>
                            <option value="90">90 Days (3 Months)</option>
                            <option value="180">180 Days (6 Months)</option>
                            <option value="365">365 Days (1 Year)</option>
                            <option value="0">Unlimited (No Auto-Expiry)</option>
                        </select>
                    </div>
                    <div class="actions">
                        <a href="{changelist_url}" class="btn btn-cancel">Cancel</a>
                        <button type="submit" class="btn btn-primary">✔ Confirm Package &amp; Send Email</button>
                    </div>
                </form>
            </div>
        </body>
        </html>
        """
        return HttpResponse(html)

    def deactivate_tenant_view(self, request, tenant_id):
        tenant = Tenant.objects.filter(pk=tenant_id).first()
        if tenant:
            tenant.status = "inactive"
            tenant.is_active = False
            tenant.save()
            self.message_user(request, f"Tenant '{tenant.name}' has been deactivated (status set to inactive).")
        return redirect(reverse("admin:api_tenant_changelist"))

    def save_model(self, request, obj, form, change):
        was_inactive_or_trial = False
        orig_plan = None
        if change:
            orig = Tenant.objects.filter(pk=obj.pk).first()
            if orig:
                orig_plan = orig.plan
                if not orig.is_active or orig.status in ("pending", "expired", "inactive"):
                    was_inactive_or_trial = True

        if "is_active" in form.changed_data:
            if obj.is_active:
                obj.status = "trial" if (obj.plan == "trial" and obj.status == "pending") else "active"
            else:
                obj.status = "inactive"
        elif "status" in form.changed_data:
            obj.is_active = True if obj.status in ("active", "trial") else False

        if obj.plan in ("growth", "enterprise") and obj.status == "active" and obj.is_active:
            obj.trial_ends_at = None
            if not obj.subscription_ends_at:
                obj.subscription_ends_at = timezone.now() + datetime.timedelta(days=30)

        super().save_model(request, obj, form, change)

        plan_upgraded = orig_plan != obj.plan and obj.plan in ("growth", "enterprise")
        if (was_inactive_or_trial or plan_upgraded) and obj.is_active and obj.status in ("active", "trial"):
            try:
                if obj.plan in ("growth", "enterprise"):
                    from .emails import send_subscription_upgraded_email
                    send_subscription_upgraded_email(obj)
                else:
                    from .emails import send_account_approved_email
                    send_account_approved_email(obj)
            except Exception:
                pass

    def save_related(self, request, form, formsets, change):
        super().save_related(request, form, formsets, change)

    def changeform_view(self, request, object_id=None, form_url='', extra_context=None):
        extra_context = extra_context or {}
        if object_id:
            tenant = Tenant.objects.filter(pk=object_id).first()
            if tenant:
                extra_context["current_tenant"] = tenant
                extra_context["active_tenant_section"] = "business_info"
        return super().changeform_view(request, object_id, form_url, extra_context=extra_context)

    fieldsets = (
        ("Business Profile", {
            "fields": ("id", "name", "slug", "business_type", "domain", "status", "is_active", "plan", "trial_ends_at", "subscription_ends_at", "created_at")
        }),
        ("Contact & Location", {
            "fields": ("phone", "email", "address")
        }),
        ("Financial & Currency", {
            "fields": ("currency", "vat_rate")
        }),
    )

    # ── Custom column: city extracted from address ─────────────────────────
    def city_display(self, obj):
        addr = (obj.address or "").strip()
        city = addr.split(",")[0].strip() if "," in addr else addr
        return city or "—"
    city_display.short_description = "City"

    # ── Custom column: customer count ──────────────────────────────────────
    def customers_count(self, obj):
        count = obj.customers.count()
        if count == 0:
            return "—"
        url = f"/admin/api/customer/?tenant__id__exact={obj.id}"
        return format_html(
            '<a href="{}" style="font-weight:600;">👥 {} customers</a>',
            url, count
        )
    customers_count.short_description = "Customers"

    # ── Bulk actions ───────────────────────────────────────────────────────
    @admin.action(description="✔ Approve & Activate selected new accounts (keep Trial/Plan)")
    def activate_businesses(self, request, queryset):
        for tenant in queryset:
            if (tenant.plan or "trial") == "trial":
                tenant.status = "trial"
                tenant.is_active = True
                if not tenant.trial_ends_at or tenant.trial_ends_at < timezone.now():
                    tenant.trial_ends_at = timezone.now() + datetime.timedelta(days=14)
            else:
                tenant.status = "active"
                tenant.is_active = True
                tenant.trial_ends_at = None
                if not tenant.subscription_ends_at:
                    tenant.subscription_ends_at = timezone.now() + datetime.timedelta(days=30)
            tenant.save()
            try:
                from .emails import send_account_approved_email
                send_account_approved_email(tenant)
            except Exception:
                pass
        self.message_user(request, f"{queryset.count()} business(es) approved and activated. Emails dispatched.")

    @admin.action(description="🚀 Upgrade & Activate to Growth Plan (30 days)")
    def upgrade_to_growth(self, request, queryset):
        for tenant in queryset:
            tenant.plan = "growth"
            tenant.status = "active"
            tenant.is_active = True
            tenant.trial_ends_at = None
            tenant.subscription_ends_at = timezone.now() + datetime.timedelta(days=30)
            tenant.save()
            try:
                from .emails import send_subscription_upgraded_email
                send_subscription_upgraded_email(tenant)
            except Exception:
                pass
        self.message_user(request, f"{queryset.count()} business(es) upgraded to Growth Plan (30 days). Confirmation emails sent.")

    @admin.action(description="🏢 Upgrade & Activate to Enterprise Plan (30 days)")
    def upgrade_to_enterprise(self, request, queryset):
        for tenant in queryset:
            tenant.plan = "enterprise"
            tenant.status = "active"
            tenant.is_active = True
            tenant.trial_ends_at = None
            tenant.subscription_ends_at = timezone.now() + datetime.timedelta(days=30)
            tenant.save()
            try:
                from .emails import send_subscription_upgraded_email
                send_subscription_upgraded_email(tenant)
            except Exception:
                pass
        self.message_user(request, f"{queryset.count()} business(es) upgraded to Enterprise Plan (30 days). Confirmation emails sent.")

    @admin.action(description="✘ Deactivate selected tenants (set to inactive)")
    def deactivate_businesses(self, request, queryset):
        updated = queryset.update(status="inactive", is_active=False)
        self.message_user(request, f"{updated} business(es) deactivated (set to inactive).")

@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ("email", "username", "name", "phone", "is_staff", "is_superuser")
    search_fields = ("email", "username", "name", "phone")
    list_filter = ("is_staff", "is_superuser")

@admin.register(Membership)
class MembershipAdmin(TenantScopedModelAdmin):
    list_display = ("user", "tenant", "role", "designation", "created_at")
    search_fields = ("user__email", "tenant__name", "role")
    list_filter = ("tenant", "role")

@admin.register(Category)
class CategoryAdmin(TenantScopedModelAdmin):
    list_display = ("name", "tenant", "icon")
    search_fields = ("name", "tenant__name")
    list_filter = ("tenant",)

@admin.register(Supplier)
class SupplierAdmin(TenantScopedModelAdmin):
    list_display = ("name", "tenant", "contact_person", "phone", "email")
    search_fields = ("name", "tenant__name", "phone")
    list_filter = ("tenant",)

@admin.register(Product)
class ProductAdmin(TenantScopedModelAdmin):
    list_display = ("name", "sku", "tenant", "buying_price", "selling_price", "current_stock", "min_stock_level", "is_active")
    search_fields = ("name", "sku", "barcode", "tenant__name")
    list_filter = ("tenant", "is_active", "category")

class SaleItemInline(admin.TabularInline):
    model = SaleItem
    extra = 0

@admin.register(Sale)
class SaleAdmin(TenantScopedModelAdmin):
    list_display = ("invoice_number", "tenant", "customer_name", "total_amount", "payment_status", "payment_method", "created_at")
    search_fields = ("invoice_number", "customer_name", "tenant__name")
    list_filter = ("tenant", "payment_status", "payment_method")
    inlines = [SaleItemInline]

@admin.register(Customer)
class CustomerAdmin(TenantScopedModelAdmin):
    list_display = ("name", "tenant", "phone", "credit_limit", "total_purchases", "loyalty_points")
    search_fields = ("name", "phone", "tenant__name")
    list_filter = ("tenant",)

@admin.register(Expense)
class ExpenseAdmin(TenantScopedModelAdmin):
    list_display = ("title", "tenant", "amount", "category", "date")
    search_fields = ("title", "tenant__name")
    list_filter = ("tenant", "category")

@admin.register(StaffMember)
class StaffMemberAdmin(TenantScopedModelAdmin):
    list_display = ("name", "tenant", "role", "monthly_salary", "status")
    search_fields = ("name", "role", "tenant__name")
    list_filter = ("tenant", "status")

@admin.register(PayrollRecord)
class PayrollRecordAdmin(TenantScopedModelAdmin):
    list_display = ("staff", "tenant", "month", "net_salary", "status", "payment_date")
    search_fields = ("staff__name", "tenant__name", "month")
    list_filter = ("tenant", "status")

@admin.register(Target)
class TargetAdmin(TenantScopedModelAdmin):
    list_display = ("title", "tenant", "type", "assigned_to_staff", "target_amount", "current_amount", "period", "status")
    search_fields = ("title", "tenant__name", "assigned_to_staff__name")
    list_filter = ("tenant", "type", "period", "status")

@admin.register(Notification)
class NotificationAdmin(TenantScopedModelAdmin):
    list_display = ("title", "tenant", "type", "is_read", "created_at")
    search_fields = ("title", "tenant__name")
    list_filter = ("tenant", "type", "is_read")


@admin.register(Branch)
class BranchAdmin(TenantScopedModelAdmin):
    list_display = ("name", "tenant", "location", "phone", "is_main", "is_active", "created_at")
    search_fields = ("name", "tenant__name", "location")
    list_filter = ("tenant", "is_main", "is_active")


@admin.register(Inquiry)
class InquiryAdmin(admin.ModelAdmin):
    list_display = ("name", "email", "phone", "business_name", "inquiry_type", "is_resolved", "created_at")
    search_fields = ("name", "email", "phone", "business_name", "message")
    list_filter = ("inquiry_type", "is_resolved", "created_at")
    list_editable = ("is_resolved",)


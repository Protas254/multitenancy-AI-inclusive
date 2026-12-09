import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

// Layouts
import AppLayout from "./pages/app/AppLayout";
import AuthLayout from "./pages/auth/AuthLayout";

// Landing and General
import LandingPage from "./pages/LandingPage";
import AboutPage from "./pages/AboutPage";
import PricingPage from "./pages/PricingPage";
import NotFoundPage from "./pages/NotFoundPage";

// Marketing & SEO Pages
import FeaturesIndexPage from "./pages/features/FeaturesIndexPage";
import FeatureDetailPage from "./pages/features/FeatureDetailPage";
import IndustriesIndexPage from "./pages/industries/IndustriesIndexPage";
import IndustryDetailPage from "./pages/industries/IndustryDetailPage";
import ResourcesIndexPage from "./pages/resources/ResourcesIndexPage";
import ResourceDetailPage from "./pages/resources/ResourceDetailPage";
import HowItWorksPage from "./pages/marketing/HowItWorksPage";
import SecurityPage from "./pages/marketing/SecurityPage";
import LegalPage from "./pages/marketing/LegalPage";
import BookDemoPage from "./pages/marketing/BookDemoPage";
import ContactPage from "./pages/marketing/ContactPage";

// Analytics Route Listener
import { AnalyticsTracker } from "./components/common/AnalyticsTracker";

// Auth Pages
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage";
import VerifyEmailPage from "./pages/auth/VerifyEmailPage";

// Onboarding
import OnboardingPage from "./pages/onboarding/OnboardingPage";

// App Modules
import DashboardPage from "./pages/app/DashboardPage";
import PosPage from "./pages/app/PosPage";
import RemoteScannerPage from "./pages/app/RemoteScannerPage";
import InventoryPage from "./pages/app/InventoryPage";
import ProductsPage from "./pages/app/ProductsPage";
import ProductDetailPage from "./pages/app/ProductDetailPage";
import SalesPage from "./pages/app/SalesPage";
import SaleDetailPage from "./pages/app/SaleDetailPage";
import InvoicesPage from "./pages/app/InvoicesPage";
import NewInvoicePage from "./pages/app/NewInvoicePage";
import InvoiceDetailPage from "./pages/app/InvoiceDetailPage";
import CustomersPage from "./pages/app/CustomersPage";
import CustomerDetailPage from "./pages/app/CustomerDetailPage";
import SuppliersPage from "./pages/app/SuppliersPage";
import SupplierDetailPage from "./pages/app/SupplierDetailPage";
import StaffPage from "./pages/app/StaffPage";
import StaffDetailPage from "./pages/app/StaffDetailPage";
import ExpensesPage from "./pages/app/ExpensesPage";
import PurchasesPage from "./pages/app/PurchasesPage";
import CreditPage from "./pages/app/CreditPage";
import PayrollPage from "./pages/app/PayrollPage";
import LoyaltyPage from "./pages/app/LoyaltyPage";
import TargetsPage from "./pages/app/TargetsPage";
import ReportsPage from "./pages/app/ReportsPage";
import ReconciliationReportsPage from "./pages/app/ReconciliationReportsPage";
import NotificationsPage from "./pages/app/NotificationsPage";
import SettingsPage from "./pages/app/SettingsPage";

import { ProtectedModuleRoute } from "./components/auth/ProtectedModuleRoute";

export default function App() {
  return (
    <BrowserRouter>
      <AnalyticsTracker />
      <Routes>
        {/* Public Landing, Marketing, Feature & Industry Pages */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/features" element={<FeaturesIndexPage />} />
        <Route path="/features/:slug" element={<FeatureDetailPage />} />
        <Route path="/industries" element={<IndustriesIndexPage />} />
        <Route path="/industries/:slug" element={<IndustryDetailPage />} />
        <Route path="/resources" element={<ResourcesIndexPage />} />
        <Route path="/resources/:slug" element={<ResourceDetailPage />} />
        <Route path="/how-it-works" element={<HowItWorksPage />} />
        <Route path="/security" element={<SecurityPage />} />
        <Route path="/privacy-policy" element={<LegalPage type="privacy" />} />
        <Route path="/terms" element={<LegalPage type="terms" />} />
        <Route path="/terms-of-service" element={<LegalPage type="terms" />} />
        <Route path="/book-demo" element={<BookDemoPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/free-trial" element={<Navigate to="/register" replace />} />
        <Route path="/integrations" element={<Navigate to="/features/mpesa-pos-integration" replace />} />
        <Route path="/integrations/mpesa" element={<Navigate to="/features/mpesa-pos-integration" replace />} />
        {/* Backward-compatible 301 redirects for legacy URLs */}
        <Route path="/features/mpesa" element={<Navigate to="/features/mpesa-pos-integration" replace />} />
        <Route path="/features/purchases" element={<Navigate to="/features/purchase-order-management" replace />} />

        {/* Admin Route - Redirect to Dashboard */}
        <Route path="/admin" element={<Navigate to="/dashboard" replace />} />

        {/* Onboarding Flow - Redirect to Dashboard */}
        <Route path="/onboarding" element={<Navigate to="/dashboard" replace />} />

        {/* Authentication Routes */}
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
        </Route>

        {/* Core SaaS App Routes */}
        <Route element={<AppLayout />}>
          {/* Operations Available to all roles with their specific views */}
          <Route path="/dashboard" element={
            <ProtectedModuleRoute module="dashboard">
              <DashboardPage />
            </ProtectedModuleRoute>
          } />
          <Route path="/pos" element={
            <ProtectedModuleRoute module="pos">
              <PosPage />
            </ProtectedModuleRoute>
          } />
          <Route path="/inventory" element={
            <ProtectedModuleRoute module="inventory" action="create">
              <InventoryPage />
            </ProtectedModuleRoute>
          } />
          <Route path="/products" element={
            <ProtectedModuleRoute module="products">
              <ProductsPage />
            </ProtectedModuleRoute>
          } />
          <Route path="/products/:id" element={
            <ProtectedModuleRoute module="products">
              <ProductDetailPage />
            </ProtectedModuleRoute>
          } />
          <Route path="/sales" element={
            <ProtectedModuleRoute module="sales">
              <SalesPage />
            </ProtectedModuleRoute>
          } />
          <Route path="/sales/:id" element={
            <ProtectedModuleRoute module="sales">
              <SaleDetailPage />
            </ProtectedModuleRoute>
          } />

          {/* Customer CRM and Invoices */}
          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/customers/:id" element={<CustomerDetailPage />} />
          <Route
            path="/invoices"
            element={
              <ProtectedModuleRoute module="invoices">
                <InvoicesPage />
              </ProtectedModuleRoute>
            }
          />
          <Route
            path="/invoices/new"
            element={
              <ProtectedModuleRoute module="invoices" action="create">
                <NewInvoicePage />
              </ProtectedModuleRoute>
            }
          />
          <Route
            path="/invoices/:id"
            element={
              <ProtectedModuleRoute module="invoices">
                <InvoiceDetailPage />
              </ProtectedModuleRoute>
            }
          />

          {/* Protected Financial & Wholesale Management Areas */}
          <Route
            path="/purchases"
            element={
              <ProtectedModuleRoute module="purchases">
                <PurchasesPage />
              </ProtectedModuleRoute>
            }
          />
          <Route
            path="/suppliers"
            element={
              <ProtectedModuleRoute module="suppliers">
                <SuppliersPage />
              </ProtectedModuleRoute>
            }
          />
          <Route
            path="/suppliers/:id"
            element={
              <ProtectedModuleRoute module="suppliers">
                <SupplierDetailPage />
              </ProtectedModuleRoute>
            }
          />
          <Route
            path="/expenses"
            element={
              <ProtectedModuleRoute module="expenses">
                <ExpensesPage />
              </ProtectedModuleRoute>
            }
          />
          <Route
            path="/credit"
            element={
              <ProtectedModuleRoute module="credit">
                <CreditPage />
              </ProtectedModuleRoute>
            }
          />
          <Route
            path="/payroll"
            element={
              <ProtectedModuleRoute module="payroll" minPlan="enterprise">
                <PayrollPage />
              </ProtectedModuleRoute>
            }
          />
          <Route
            path="/staff"
            element={
              <ProtectedModuleRoute module="staff">
                <StaffPage />
              </ProtectedModuleRoute>
            }
          />
          <Route
            path="/staff/:id"
            element={
              <ProtectedModuleRoute module="staff">
                <StaffDetailPage />
              </ProtectedModuleRoute>
            }
          />
          <Route
            path="/targets"
            element={
              <ProtectedModuleRoute module="targets">
                <TargetsPage />
              </ProtectedModuleRoute>
            }
          />
          <Route
            path="/loyalty"
            element={
              <ProtectedModuleRoute module="loyalty" minPlan="growth">
                <LoyaltyPage />
              </ProtectedModuleRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedModuleRoute module="reports">
                <ReportsPage />
              </ProtectedModuleRoute>
            }
          />
          <Route
            path="/reports/closing"
            element={
              <ProtectedModuleRoute module="reports">
                <ReconciliationReportsPage />
              </ProtectedModuleRoute>
            }
          />
          <Route
            path="/closing-reports"
            element={
              <ProtectedModuleRoute module="reports">
                <ReconciliationReportsPage />
              </ProtectedModuleRoute>
            }
          />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route
            path="/settings"
            element={
              <ProtectedModuleRoute module="settings">
                <SettingsPage />
              </ProtectedModuleRoute>
            }
          />
        </Route>

        {/* Mobile Remote Scanner (authorized by pairing session token) */}
        <Route path="/scan/:sessionId" element={<RemoteScannerPage />} />

        {/* 404 Catch-All */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}

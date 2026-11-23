from django.core.management.base import BaseCommand
from django.utils import timezone
from api.models import Tenant


class Command(BaseCommand):
    help = "Marks trial tenants as expired in the database when their trial_ends_at has passed."

    def handle(self, *args, **options):
        now = timezone.now()
        expired = Tenant.objects.filter(
            status="trial",
            trial_ends_at__lt=now,
        )
        count = expired.update(status="expired", is_active=False)
        self.stdout.write(self.style.SUCCESS(f"Marked {count} trial tenant(s) as expired."))

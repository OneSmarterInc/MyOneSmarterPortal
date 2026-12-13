from django.db import migrations, models


def use_general_theme(apps, schema_editor):
    events = apps.get_model('attendance', 'CompanyCelebration')
    events.objects.using(schema_editor.connection.alias).filter(theme='onam').update(theme='general')


class Migration(migrations.Migration):

    dependencies = [
        ('attendance', '0030_celebration_recipient'),
    ]

    operations = [
        migrations.RunPython(use_general_theme, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='companycelebration',
            name='theme',
            field=models.CharField(choices=[('general', 'general'), ('birthday', 'birthday'), ('christmas', 'christmas'), ('halloween', 'halloween'), ('diwali', 'diwali'), ('holi', 'holi'), ('new-year', 'new-year'), ('independence', 'independence'), ('republic', 'republic'), ('navratri', 'navratri'), ('anniversary', 'anniversary'), ('achievement', 'achievement'), ('welcome', 'welcome'), ('gratitude', 'gratitude')], max_length=24),
        ),
    ]

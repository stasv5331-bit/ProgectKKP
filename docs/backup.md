# Резервное копирование PostgreSQL

Используйте переменные подключения, указанные в README, и каталог вне репозитория.

```powershell
pg_dump --format=custom --file=repair_calculator.dump repair_calculator
pg_restore --list repair_calculator.dump
```

Для проверки восстановления создайте отдельную пустую базу `repair_calculator_restore` и выполните `pg_restore --exit-on-error --dbname=repair_calculator_restore repair_calculator.dump`. Не используйте рабочую базу для пробного восстановления.

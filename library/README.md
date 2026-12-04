# KinoStream — Онлайн-кинотеатр и видеопрокат

Учебный веб-проект онлайн-кинотеатра и сервиса видеопроката, реализованный на **Java 17**, **Spring Boot 3.2.5**, **Spring Data JPA**, **Spring Security 6**, **Thymeleaf** и **H2**.

## Требования
- JDK 17 или выше
- Apache Maven 3.8+

## Запуск проекта

1. Перейдите в папку `library` (где находится `pom.xml`).
2. Выполните команду:
   ```bash
   mvn spring-boot:run
   ```
3. Откройте в браузере:
   - Сайт: [http://localhost:8080](http://localhost:8080)
   - Консоль H2: [http://localhost:8080/h2-console](http://localhost:8080/h2-console)
     - JDBC URL: `jdbc:h2:file:./data/cinemadb`
     - User Name: `sa`
     - Password: *(пустой)*

## Тестовые учётные записи

| Роль | Логин | Пароль | Доступ |
|------|-------|--------|--------|
| Администратор (`ADMIN`) | `admin` | `admin123` | Полный доступ + `/admin` |
| Пользователь (`USER`) | `user` | `user123` | Каталог, корзина, оформление заказа, «Мои заказы» |

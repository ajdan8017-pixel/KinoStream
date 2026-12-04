package com.cinema.config;

import com.cinema.model.Movie;
import com.cinema.model.Order;
import com.cinema.model.OrderItem;
import com.cinema.model.Role;
import com.cinema.model.User;
import com.cinema.repository.MovieRepository;
import com.cinema.repository.OrderRepository;
import com.cinema.repository.UserRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Component
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final MovieRepository movieRepository;
    private final OrderRepository orderRepository;
    private final PasswordEncoder passwordEncoder;

    public DataInitializer(UserRepository userRepository,
                           MovieRepository movieRepository,
                           OrderRepository orderRepository,
                           PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.movieRepository = movieRepository;
        this.orderRepository = orderRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        User regularUser = initUsers();
        List<Movie> movies = initMovies();
        initSampleOrder(regularUser, movies);
    }

    private User initUsers() {
        User admin = userRepository.findByUsername("admin").orElse(null);
        if (admin == null) {
            admin = new User();
            admin.setUsername("admin");
            admin.setEmail("admin@kinostream.local");
            admin.setPassword(passwordEncoder.encode("admin123"));
            admin.setRole(Role.ADMIN);
            userRepository.save(admin);
        }

        User user = userRepository.findByUsername("user").orElse(null);
        if (user == null) {
            user = new User();
            user.setUsername("user");
            user.setEmail("user@kinostream.local");
            user.setPassword(passwordEncoder.encode("user123"));
            user.setRole(Role.USER);
            user = userRepository.save(user);
        }
        return user;
    }

    private List<Movie> initMovies() {
        if (movieRepository.count() > 0) {
            return movieRepository.findAll();
        }

        List<Movie> movies = List.of(
                createMovie(
                        "Дюна: Часть вторая",
                        "Фантастика",
                        2024,
                        166,
                        8.8,
                        "Дени Вильнёв",
                        "Пол Атрейдес объединяется с Чани и фременами, чтобы отомстить заговорщикам, уничтожившим его семью, и предотвратить страшное будущее, которое видит только он.",
                        "https://picsum.photos/seed/dune2/400/600",
                        "https://picsum.photos/seed/dune2-bg/1400/700",
                        "https://www.youtube.com/embed/Way9Dexny3w",
                        new BigDecimal("249.00"),
                        new BigDecimal("599.00"),
                        true,
                        true,
                        true
                ),
                createMovie(
                        "Интерстеллар",
                        "Фантастика",
                        2014,
                        169,
                        9.0,
                        "Кристофер Нолан",
                        "Когда засуха приводит человечество к продовольственному кризису, команда исследователей отправляется через червоточину в поисках новой планеты для жизни.",
                        "https://picsum.photos/seed/interstellar/400/600",
                        "https://picsum.photos/seed/interstellar-bg/1400/700",
                        "https://www.youtube.com/embed/zSWdZVtXT7E",
                        new BigDecimal("199.00"),
                        new BigDecimal("499.00"),
                        true,
                        false,
                        false
                ),
                createMovie(
                        "Оппенгеймер",
                        "Драма",
                        2023,
                        180,
                        8.6,
                        "Кристофер Нолан",
                        "История жизни американского физика-теоретика Роберта Оппенгеймера, стоявшего во главе первых разработок ядерного оружия в рамках Манхэттенского проекта.",
                        "https://picsum.photos/seed/oppenheimer/400/600",
                        "https://picsum.photos/seed/oppenheimer-bg/1400/700",
                        "https://www.youtube.com/embed/uYPbbksJxIg",
                        new BigDecimal("229.00"),
                        new BigDecimal("549.00"),
                        true,
                        true,
                        false
                ),
                createMovie(
                        "Джон Уик 4",
                        "Боевик",
                        2023,
                        169,
                        8.2,
                        "Чад Стахелски",
                        "Джон Уик находит способ одержать победу над Правлением Кланов. Но прежде чем обрести свободу, ему предстоит сразиться с новым могущественным врагом.",
                        "https://picsum.photos/seed/johnwick4/400/600",
                        "https://picsum.photos/seed/johnwick4-bg/1400/700",
                        "https://www.youtube.com/embed/qEVUtrk8_B4",
                        new BigDecimal("199.00"),
                        new BigDecimal("479.00"),
                        true,
                        false,
                        false
                ),
                createMovie(
                        "Начало",
                        "Триллер",
                        2010,
                        148,
                        8.9,
                        "Кристофер Нолан",
                        "Кобб — талантливый вор, лучший в опасном искусстве извлечения ценных секретов из глубин подсознания во время сна. Ему предлагают последний шанс вернуть прежнюю жизнь.",
                        "https://picsum.photos/seed/inception/400/600",
                        "https://picsum.photos/seed/inception-bg/1400/700",
                        "https://www.youtube.com/embed/YoHD9XEInc0",
                        new BigDecimal("179.00"),
                        new BigDecimal("449.00"),
                        true,
                        false,
                        false
                ),
                createMovie(
                        "Джентльмены",
                        "Боевик",
                        2019,
                        113,
                        8.6,
                        "Гай Ричи",
                        "Талантливый выпускник Оксфорда пытается продать свою высокодоходную империю в Лондоне династии миллиардеров из США, что запускает цепочку интриг и шантажа.",
                        "https://picsum.photos/seed/gentlemen/400/600",
                        "https://picsum.photos/seed/gentlemen-bg/1400/700",
                        "https://www.youtube.com/embed/Ify9S7hj480",
                        new BigDecimal("169.00"),
                        new BigDecimal("429.00"),
                        true,
                        false,
                        false
                ),
                createMovie(
                        "Головоломка 2",
                        "Анимация",
                        2024,
                        96,
                        8.1,
                        "Келси Манн",
                        "Головной отдел сознания повзрослевшей Райли подвергается внезапной перестройке, когда к уже знакомым эмоциям присоединяются Тревожность, Зависть и Смущение.",
                        "https://picsum.photos/seed/insideout2/400/600",
                        "https://picsum.photos/seed/insideout2-bg/1400/700",
                        "https://www.youtube.com/embed/LEjhY15eCx0",
                        new BigDecimal("249.00"),
                        new BigDecimal("599.00"),
                        false,
                        true,
                        false
                ),
                createMovie(
                        "Бегущий по лезвию 2049",
                        "Фантастика",
                        2017,
                        164,
                        8.3,
                        "Дени Вильнёв",
                        "Офицер полиции Кей раскрывает давно похороненную тайну, способную погрузить остатки общества в хаос, и отправляется на поиски пропавшего Рика Декарда.",
                        "https://picsum.photos/seed/bladerunner2049/400/600",
                        "https://picsum.photos/seed/bladerunner2049-bg/1400/700",
                        "https://www.youtube.com/embed/gCcx85zbxz4",
                        new BigDecimal("189.00"),
                        new BigDecimal("459.00"),
                        false,
                        false,
                        false
                ),
                createMovie(
                        "Достать ножи",
                        "Триллер",
                        2019,
                        130,
                        8.1,
                        "Райан Джонсон",
                        "Знаменитый автор детективов умирает сразу после празднования своего 85-летия. За расследование загадочного дела берётся эксцентричный сыщик Бенуа Блан.",
                        "https://picsum.photos/seed/knivesout/400/600",
                        "https://picsum.photos/seed/knivesout-bg/1400/700",
                        "https://www.youtube.com/embed/qGqiHJTsRkQ",
                        new BigDecimal("159.00"),
                        new BigDecimal("399.00"),
                        false,
                        true,
                        false
                ),
                createMovie(
                        "Гранд Будапешт",
                        "Комедия",
                        2014,
                        99,
                        8.1,
                        "Уэс Андерсон",
                        "Увлекательные приключения легендарного консьержа Густава и его юного друга портье Зеро в европейском отеле в период между двумя мировыми войнами.",
                        "https://picsum.photos/seed/budapest/400/600",
                        "https://picsum.photos/seed/budapest-bg/1400/700",
                        "https://www.youtube.com/embed/1Fg5iWmQjwk",
                        new BigDecimal("149.00"),
                        new BigDecimal("379.00"),
                        false,
                        true,
                        false
                )
        );

        return movieRepository.saveAll(movies);
    }

    private void initSampleOrder(User user, List<Movie> movies) {
        if (orderRepository.count() > 0 || user == null || movies.size() < 2) {
            return;
        }

        Movie first = movies.get(0);
        Movie second = movies.get(1);

        Order order = new Order();
        order.setUser(user);
        order.setCustomerName("Александр Смирнов");
        order.setCustomerEmail(user.getEmail());
        order.setPaymentMethod("Банковская карта");
        order.setStatus("ОПЛАЧЕН");
        order.setCreatedAt(LocalDateTime.now().minusDays(2));

        OrderItem item1 = new OrderItem();
        item1.setOrder(order);
        item1.setMovieId(first.getId());
        item1.setMovieTitle(first.getTitle());
        item1.setPosterUrl(first.getPosterUrl());
        item1.setPurchaseType("RENT");
        item1.setQuantity(1);
        item1.setUnitPrice(first.getRentPrice());

        OrderItem item2 = new OrderItem();
        item2.setOrder(order);
        item2.setMovieId(second.getId());
        item2.setMovieTitle(second.getTitle());
        item2.setPosterUrl(second.getPosterUrl());
        item2.setPurchaseType("BUY");
        item2.setQuantity(1);
        item2.setUnitPrice(second.getBuyPrice());

        order.getItems().add(item1);
        order.getItems().add(item2);
        order.setTotalAmount(first.getRentPrice().add(second.getBuyPrice()));

        orderRepository.save(order);
    }

    private Movie createMovie(String title,
                              String genre,
                              Integer releaseYear,
                              Integer durationMinutes,
                              Double rating,
                              String director,
                              String description,
                              String posterUrl,
                              String backdropUrl,
                              String trailerUrl,
                              BigDecimal rentPrice,
                              BigDecimal buyPrice,
                              boolean popular,
                              boolean newRelease,
                              boolean featured) {
        Movie movie = new Movie();
        movie.setTitle(title);
        movie.setGenre(genre);
        movie.setReleaseYear(releaseYear);
        movie.setDurationMinutes(durationMinutes);
        movie.setRating(rating);
        movie.setDirector(director);
        movie.setDescription(description);
        movie.setPosterUrl(posterUrl);
        movie.setBackdropUrl(backdropUrl);
        movie.setTrailerUrl(trailerUrl);
        movie.setRentPrice(rentPrice);
        movie.setBuyPrice(buyPrice);
        movie.setPopular(popular);
        movie.setNewRelease(newRelease);
        movie.setFeatured(featured);
        return movie;
    }
}

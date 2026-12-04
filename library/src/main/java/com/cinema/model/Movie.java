package com.cinema.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

@Entity
@Table(name = "movies")
public class Movie {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank(message = "Введите название фильма")
    @Size(max = 150, message = "Название не должно превышать 150 символов")
    @Column(nullable = false, length = 150)
    private String title;

    @NotBlank(message = "Укажите жанр")
    @Size(max = 60, message = "Жанр не должен превышать 60 символов")
    @Column(nullable = false, length = 60)
    private String genre;

    @NotNull(message = "Укажите год выпуска")
    @Min(value = 1900, message = "Год должен быть не менее 1900")
    @Max(value = 2035, message = "Год должен быть не более 2035")
    @Column(name = "release_year", nullable = false)
    private Integer releaseYear;

    @NotNull(message = "Укажите длительность в минутах")
    @Min(value = 1, message = "Длительность должна быть больше 0")
    @Max(value = 600, message = "Длительность не должна превышать 600 минут")
    @Column(name = "duration_minutes", nullable = false)
    private Integer durationMinutes = 120;

    @NotNull(message = "Укажите рейтинг")
    @DecimalMin(value = "0.0", message = "Рейтинг от 0.0 до 10.0")
    @DecimalMax(value = "10.0", message = "Рейтинг от 0.0 до 10.0")
    @Column(nullable = false)
    private Double rating = 8.0;

    @NotBlank(message = "Укажите режиссёра")
    @Size(max = 120, message = "Имя режиссёра не должно превышать 120 символов")
    @Column(nullable = false, length = 120)
    private String director = "Не указан";

    @NotBlank(message = "Добавьте описание фильма")
    @Size(max = 2000, message = "Описание не должно превышать 2000 символов")
    @Column(nullable = false, length = 2000)
    private String description;

    @NotBlank(message = "Укажите URL постера")
    @Size(max = 500, message = "URL постера слишком длинный")
    @Column(name = "poster_url", nullable = false, length = 500)
    private String posterUrl;

    @Size(max = 500, message = "URL фона слишком длинный")
    @Column(name = "backdrop_url", length = 500)
    private String backdropUrl;

    @NotBlank(message = "Укажите embed-ссылку на трейлер (YouTube)")
    @Size(max = 500, message = "URL трейлера слишком длинный")
    @Column(name = "trailer_url", nullable = false, length = 500)
    private String trailerUrl = "https://www.youtube.com/embed/dQw4w9WgXcQ";

    @NotNull(message = "Укажите цену аренды")
    @DecimalMin(value = "1.00", message = "Цена аренды должна быть не менее 1.00")
    @Column(name = "rent_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal rentPrice;

    @NotNull(message = "Укажите цену покупки")
    @DecimalMin(value = "1.00", message = "Цена покупки должна быть не менее 1.00")
    @Column(name = "buy_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal buyPrice;

    @Column(nullable = false)
    private boolean popular = false;

    @Column(name = "new_release", nullable = false)
    private boolean newRelease = false;

    @Column(nullable = false)
    private boolean featured = false;

    public Movie() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getGenre() {
        return genre;
    }

    public void setGenre(String genre) {
        this.genre = genre;
    }

    public Integer getReleaseYear() {
        return releaseYear;
    }

    public void setReleaseYear(Integer releaseYear) {
        this.releaseYear = releaseYear;
    }

    public Integer getDurationMinutes() {
        return durationMinutes;
    }

    public void setDurationMinutes(Integer durationMinutes) {
        this.durationMinutes = durationMinutes;
    }

    public Double getRating() {
        return rating;
    }

    public void setRating(Double rating) {
        this.rating = rating;
    }

    public String getDirector() {
        return director;
    }

    public void setDirector(String director) {
        this.director = director;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getPosterUrl() {
        return posterUrl;
    }

    public void setPosterUrl(String posterUrl) {
        this.posterUrl = posterUrl;
    }

    public String getBackdropUrl() {
        return backdropUrl;
    }

    public void setBackdropUrl(String backdropUrl) {
        this.backdropUrl = backdropUrl;
    }

    public String getTrailerUrl() {
        return trailerUrl;
    }

    public void setTrailerUrl(String trailerUrl) {
        this.trailerUrl = trailerUrl;
    }

    public BigDecimal getRentPrice() {
        return rentPrice;
    }

    public void setRentPrice(BigDecimal rentPrice) {
        this.rentPrice = rentPrice;
    }

    public BigDecimal getBuyPrice() {
        return buyPrice;
    }

    public void setBuyPrice(BigDecimal buyPrice) {
        this.buyPrice = buyPrice;
    }

    public boolean isPopular() {
        return popular;
    }

    public void setPopular(boolean popular) {
        this.popular = popular;
    }

    public boolean isNewRelease() {
        return newRelease;
    }

    public void setNewRelease(boolean newRelease) {
        this.newRelease = newRelease;
    }

    public boolean isFeatured() {
        return featured;
    }

    public void setFeatured(boolean featured) {
        this.featured = featured;
    }
}

package com.cinema.service;

import com.cinema.model.Movie;
import com.cinema.repository.MovieRepository;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class MovieService {

    private final MovieRepository movieRepository;

    public MovieService(MovieRepository movieRepository) {
        this.movieRepository = movieRepository;
    }

    @Transactional(readOnly = true)
    public List<Movie> findAll() {
        return movieRepository.findAll(Sort.by(Sort.Direction.DESC, "id"));
    }

    @Transactional(readOnly = true)
    public Movie findById(Long id) {
        return movieRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Фильм с ID " + id + " не найден"));
    }

    @Transactional(readOnly = true)
    public List<Movie> searchMovies(String query, String genre) {
        String normalizedQuery = query != null ? query.trim() : null;
        String normalizedGenre = genre != null ? genre.trim() : null;
        return movieRepository.searchMovies(normalizedQuery, normalizedGenre);
    }

    @Transactional(readOnly = true)
    public List<String> getAllGenres() {
        return movieRepository.findDistinctGenres();
    }

    @Transactional(readOnly = true)
    public List<Movie> getPopularMovies() {
        return movieRepository.findByPopularTrueOrderByRatingDesc();
    }

    @Transactional(readOnly = true)
    public List<Movie> getNewReleases() {
        return movieRepository.findByNewReleaseTrueOrderByReleaseYearDesc();
    }

    @Transactional(readOnly = true)
    public Movie getFeaturedMovie() {
        return movieRepository.findFirstByFeaturedTrueOrderByIdAsc()
                .orElseGet(() -> movieRepository.findAll().stream().findFirst().orElse(null));
    }

    @Transactional(readOnly = true)
    public List<Movie> getRelatedMovies(Movie movie) {
        return movieRepository.findTop4ByGenreAndIdNotOrderByRatingDesc(movie.getGenre(), movie.getId());
    }

    @Transactional
    public Movie save(Movie movie) {
        if (movie.getBackdropUrl() == null || movie.getBackdropUrl().isBlank()) {
            movie.setBackdropUrl(movie.getPosterUrl());
        }
        return movieRepository.save(movie);
    }

    @Transactional
    public void deleteById(Long id) {
        movieRepository.deleteById(id);
    }
}

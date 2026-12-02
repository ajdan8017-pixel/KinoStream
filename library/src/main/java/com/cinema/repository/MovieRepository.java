package com.cinema.repository;

import com.cinema.model.Movie;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface MovieRepository extends JpaRepository<Movie, Long> {

    List<Movie> findByPopularTrueOrderByRatingDesc();

    List<Movie> findByNewReleaseTrueOrderByReleaseYearDesc();

    Optional<Movie> findFirstByFeaturedTrueOrderByIdAsc();

    List<Movie> findTop4ByGenreAndIdNotOrderByRatingDesc(String genre, Long id);

    @Query("SELECT DISTINCT m.genre FROM Movie m ORDER BY m.genre ASC")
    List<String> findDistinctGenres();

    @Query("SELECT m FROM Movie m WHERE " +
            "(:genre IS NULL OR :genre = '' OR LOWER(m.genre) = LOWER(:genre)) AND " +
            "(:query IS NULL OR :query = '' OR LOWER(m.title) LIKE LOWER(CONCAT('%', :query, '%')) " +
            "OR LOWER(m.director) LIKE LOWER(CONCAT('%', :query, '%'))) " +
            "ORDER BY m.rating DESC, m.releaseYear DESC")
    List<Movie> searchMovies(@Param("query") String query, @Param("genre") String genre);
}

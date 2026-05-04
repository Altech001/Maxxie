import { useQuery } from '@tanstack/react-query';

const PEXELS_API_KEY = 'J15xmBxVpCrTHkgzNCNd3nUC1crSSQ03cRVjwvs4Uh4FsRmKZy0CzBx4';

export interface PexelsPhoto {
    id: number;
    width: number;
    height: number;
    url: string;
    photographer: string;
    photographer_url: string;
    photographer_id: number;
    avg_color: string;
    src: {
        original: string;
        large2x: string;
        large: string;
        medium: string;
        small: string;
        portrait: string;
        landscape: string;
        tiny: string;
    };
    liked: boolean;
    alt: string;
}

export interface PexelsResponse {
    total_results: number;
    page: number;
    per_page: number;
    photos: PexelsPhoto[];
    next_page?: string;
}

const fetchImages = async (query: string, perPage: number = 15): Promise<PexelsResponse> => {
    if (!query) return { total_results: 0, page: 1, per_page: perPage, photos: [] };

    const response = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${perPage}`, {
        headers: {
            Authorization: PEXELS_API_KEY,
        },
    });

    if (!response.ok) {
        throw new Error('Failed to fetch images from Pexels API');
    }

    return response.json();
};

export const useListImages = (query: string, perPage: number = 15) => {
    return useQuery({
        queryKey: ['pexelsImages', query, perPage],
        queryFn: () => fetchImages(query, perPage),
        enabled: !!query, // Only run the query if a search term is provided
        staleTime: 1000 * 60 * 5, // Cache results for 5 minutes
    });
};

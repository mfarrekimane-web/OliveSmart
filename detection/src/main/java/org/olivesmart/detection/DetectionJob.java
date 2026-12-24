package org.olivesmart.detection;

import com.fasterxml.jackson.annotation.JsonInclude;
import org.olivesmart.counting.v1.CountTreesResponse;

import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
record DetectionJob(String parcelId, Status status, Result result, String error) {
    enum Status { PENDING, RUNNING, SAVING, COMPLETED, FAILED }

    boolean isFinished() {
        return status == Status.COMPLETED || status == Status.FAILED;
    }

    record Result(int count, int imageWidth, int imageHeight, int tileCount, List<Box> detections) {
        static Result from(CountTreesResponse response) {
            List<Box> boxes = response.getDetectionsList().stream()
                    .map(box -> new Box(box.getXMin(), box.getYMin(), box.getXMax(), box.getYMax(), box.getConfidence()))
                    .toList();
            return new Result(response.getCount(), response.getImageWidth(), response.getImageHeight(),
                    response.getTileCount(), boxes);
        }
    }

    record Box(float xMin, float yMin, float xMax, float yMax, float confidence) {}
}
